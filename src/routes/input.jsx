import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from 'recharts'
import { Camera, Plus, Trash2, Wifi, WifiOff, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { useSettings } from '../lib/settingsContext'
import SaveIndicator from '../components/SaveIndicator'
import RealtimeBadge  from '../components/RealtimeBadge'
import {
  JAM_MASTER, buildReportId, emptyModelRow,
  computeTotalOutput, formatSerialRangeFull,
  ABSENCE_REASONS,
} from '../lib/masterData'
import { enqueueReport, dequeueReport, getPendingQueue } from '../lib/offlineQueue'

const TODAY_STR = new Date().toISOString().slice(0, 10)
const fmt = (n) => n?.toLocaleString('id-ID') ?? '0'

function useDebounce(fn, delay) {
  const timerRef = useRef(null)
  return useCallback((...args) => {
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => fn(...args), delay)
  }, [fn, delay])
}

// ── Conflict banner
function ConflictBanner({ onDismiss, onAccept }) {
  return (
    <div style={{
      background: 'rgba(251,158,11,0.12)', border: '1px solid var(--amber)',
      borderRadius: 8, padding: '10px 14px', marginBottom: 12,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <AlertTriangle size={14} color="var(--amber)" />
        <span style={{ fontSize: 12, color: 'var(--amber)' }}>
          <strong>Update dari cloud</strong> — ada perubahan dari user lain. Ambil data terbaru?
        </span>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-ghost" style={{ fontSize: 11, padding: '4px 10px' }} onClick={onDismiss}>Abaikan</button>
        <button className="btn" style={{ fontSize: 11, padding: '4px 10px', background: 'var(--amber)', color: '#0D1117' }} onClick={onAccept}>Ambil Data Terbaru</button>
      </div>
    </div>
  )
}

// ── Mobile-friendly slot input row (vertical layout)
function MobileSlotRow({ row, rowIdx, slots, updateSlot }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {slots.map((slotTime, si) => {
        const jumlah = row.slots?.[si]?.jumlah || 0
        return (
          <div key={si} style={{
            display: 'grid', gridTemplateColumns: '1fr 50px 50px 50px',
            gap: 6, alignItems: 'center', padding: '4px 0',
            borderBottom: si < slots.length - 1 ? '1px solid var(--border)' : 'none',
          }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'monospace' }}>{slotTime}</span>
            <input
              type="number" min="0" inputMode="numeric"
              style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 4, color: 'var(--text)', textAlign: 'center', width: '100%', fontSize: 13, fontFamily: 'monospace', padding: '4px 2px' }}
              value={row.slots?.[si]?.awal || ''}
              onChange={e => updateSlot(rowIdx, si, 'awal', e.target.value)}
              placeholder="Awal"
            />
            <input
              type="number" min="0" inputMode="numeric"
              style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 4, color: 'var(--text)', textAlign: 'center', width: '100%', fontSize: 13, fontFamily: 'monospace', padding: '4px 2px' }}
              value={row.slots?.[si]?.akhir || ''}
              onChange={e => updateSlot(rowIdx, si, 'akhir', e.target.value)}
              placeholder="Akhir"
            />
            <span style={{ textAlign: 'center', fontWeight: 700, color: 'var(--success)', fontFamily: 'monospace', fontSize: 13 }}>
              {jumlah || 0}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export default function InputPage({ activeGroup }) {
  const { settings } = useSettings()
  const leaders   = settings.leaders   || []
  const groups    = settings.groups    || {}
  const models    = settings.models    || []
  const jamMaster = settings.jamMaster || JAM_MASTER

  // ── Header state
  const [date,       setDate]       = useState(TODAY_STR)
  const [jamCode,    setJamCode]    = useState('')
  const [group,      setGroup]      = useState(activeGroup || 'A')
  const [leaderName, setLeaderName] = useState('')

  // Derived from jamCode
  const jamInfo = jamCode ? (jamMaster[jamCode] || null) : null
  const slots   = jamInfo?.slots || []
  const shift   = jamInfo?.shift  || ''
  const line    = jamInfo?.line   || ''
  const dayType = jamInfo?.dayType || ''

  // ── Model rows
  const [modelRows, setModelRows] = useState(() => [emptyModelRow(8)])
  // ── Absences + Downtimes
  const [absences,  setAbsences]  = useState([{ name: '', reason: 'Sakit' }])
  const [downtimes, setDowntimes] = useState([{ desc: '', duration_min: '' }])

  // ── Save + online state
  const [saveStatus,  setSaveStatus]  = useState('idle')
  const [lastSaved,   setLastSaved]   = useState(null)
  const [isOnline,    setIsOnline]    = useState(navigator.onLine)
  const [pendingCount,setPendingCount]= useState(0)
  const [conflict,    setConflict]    = useState(null) // { newData }
  const [isMobile,    setIsMobile]    = useState(window.innerWidth < 768)

  const screenshotRef = useRef(null)

  // Track online/offline
  useEffect(() => {
    const onOnline  = () => { setIsOnline(true);  flushQueue() }
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online',  onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online',  onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // Track mobile
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768)
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [])

  // Flush offline queue when back online
  const flushQueue = useCallback(async () => {
    const queue = getPendingQueue()
    if (!queue.length) return
    let flushed = 0
    for (const payload of queue) {
      try {
        const { error } = await supabase.from('reports').upsert(payload)
        if (!error) { dequeueReport(payload.id); flushed++ }
      } catch {}
    }
    if (flushed > 0) {
      toast.success(`${flushed} laporan offline berhasil disinkronkan`)
      setPendingCount(getPendingQueue().length)
    }
  }, [])

  useEffect(() => {
    setPendingCount(getPendingQueue().length)
  }, [])

  // Adjust model rows when slot count changes
  useEffect(() => {
    if (!jamCode) return
    const n = slots.length
    setModelRows(rows => rows.map(row => ({
      ...row,
      slots: Array.from({ length: n }, (_, i) => row.slots?.[i] || { awal: '', akhir: '', jumlah: 0 })
    })))
  }, [jamCode])

  // Update group when activeGroup prop changes
  useEffect(() => {
    if (activeGroup) setGroup(activeGroup)
  }, [activeGroup])

  // ── Build report ID
  const reportId = useMemo(() => {
    if (!date || !group || !shift || !line) return null
    return buildReportId(date, group, shift, line)
  }, [date, group, shift, line])

  // ── Load existing report
  useEffect(() => {
    if (!reportId) return
    const load = async () => {
      try {
        const { data } = await supabase.from('reports').select('*').eq('id', reportId).single()
        if (data) {
          setLeaderName(data.leader_name || '')
          setModelRows(data.models?.length ? data.models : [emptyModelRow(slots.length || 8)])
          setAbsences(data.absences?.length  ? data.absences  : [{ name: '', reason: 'Sakit' }])
          setDowntimes(data.downtimes?.length ? data.downtimes : [{ desc: '', duration_min: '' }])
        }
      } catch {}
    }
    load()

    // Realtime conflict detection
    const channel = supabase.channel(`report_input_${reportId}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'reports',
        filter: `id=eq.${reportId}`,
      }, (payload) => {
        if (payload.new) {
          setConflict({ newData: payload.new })
          setSaveStatus('syncing')
          setTimeout(() => setSaveStatus('idle'), 1500)
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [reportId])

  // Accept conflict — load remote data
  const acceptConflict = () => {
    if (!conflict?.newData) return
    const d = conflict.newData
    setLeaderName(d.leader_name || '')
    setModelRows(d.models?.length  ? d.models  : [emptyModelRow(slots.length || 8)])
    setAbsences(d.absences?.length  ? d.absences  : [{ name: '', reason: 'Sakit' }])
    setDowntimes(d.downtimes?.length ? d.downtimes : [{ desc: '', duration_min: '' }])
    setConflict(null)
    toast.success('Data terbaru dari cloud diambil')
  }

  // ── Save function
  const save = useCallback(async (rows, absRows, dtRows, leader) => {
    if (!reportId) return
    setSaveStatus('saving')
    const total = computeTotalOutput(rows)
    const payload = {
      id: reportId, date, group_name: group,
      shift: Number(shift), line, day_type: dayType,
      leader_name: leader, slots,
      models: rows, absences: absRows, downtimes: dtRows,
      total_output: total, meta: {},
    }
    if (!isOnline) {
      enqueueReport(payload)
      setPendingCount(getPendingQueue().length)
      setSaveStatus('saved')
      setLastSaved(new Date().toISOString())
      setTimeout(() => setSaveStatus('idle'), 2000)
      return
    }
    try {
      const { error } = await supabase.from('reports').upsert(payload)
      if (!error) {
        dequeueReport(reportId)
        setPendingCount(getPendingQueue().length)
        setSaveStatus('saved')
        setLastSaved(new Date().toISOString())
      } else {
        // Fallback to offline queue
        enqueueReport(payload)
        setPendingCount(getPendingQueue().length)
        setSaveStatus('error')
      }
      setTimeout(() => setSaveStatus('idle'), 2000)
    } catch {
      enqueueReport(payload)
      setPendingCount(getPendingQueue().length)
      setSaveStatus('error')
      setTimeout(() => setSaveStatus('idle'), 2500)
    }
  }, [reportId, date, group, shift, line, dayType, slots, isOnline])

  const debouncedSave = useDebounce(save, 1000)

  useEffect(() => {
    if (!reportId) return
    debouncedSave(modelRows, absences, downtimes, leaderName)
  }, [modelRows, absences, downtimes, leaderName, reportId])

  // ── Model row helpers
  const updateSlot = (rowIdx, slotIdx, field, value) => {
    setModelRows(rows => rows.map((row, ri) => {
      if (ri !== rowIdx) return row
      const newSlots = row.slots.map((s, si) => {
        if (si !== slotIdx) return s
        const updated = { ...s, [field]: value }
        if (field === 'awal' || field === 'akhir') {
          const a = Number(field === 'awal'  ? value : s.awal)
          const b = Number(field === 'akhir' ? value : s.akhir)
          updated.jumlah = (a && b && b >= a) ? b - a + 1 : 0
        }
        return updated
      })
      return { ...row, slots: newSlots }
    }))
  }

  const updateRowModel = (rowIdx, modelName) => {
    const found = models.find(m => m.name === modelName)
    setModelRows(rows => rows.map((row, ri) =>
      ri !== rowIdx ? row : { ...row, model: modelName, code: found?.code || '' }
    ))
  }

  const updateRowSeq = (rowIdx, field, value) =>
    setModelRows(rows => rows.map((row, ri) => ri !== rowIdx ? row : { ...row, [field]: value }))

  const addModelRow    = () => setModelRows(rows => [...rows, emptyModelRow(slots.length || 8)])
  const removeModelRow = (idx) => setModelRows(rows => rows.filter((_, i) => i !== idx))

  // ── Absence helpers
  const updateAbsence  = (i, f, v) => setAbsences(r => r.map((x, xi) => xi !== i ? x : { ...x, [f]: v }))
  const addAbsence     = () => setAbsences(r => [...r, { name: '', reason: 'Sakit' }])
  const removeAbsence  = (i) => setAbsences(r => r.filter((_, xi) => xi !== i))

  // ── Downtime helpers
  const updateDowntime  = (i, f, v) => setDowntimes(r => r.map((x, xi) => xi !== i ? x : { ...x, [f]: v }))
  const addDowntime     = () => setDowntimes(r => [...r, { desc: '', duration_min: '' }])
  const removeDowntime  = (i) => setDowntimes(r => r.filter((_, xi) => xi !== i))

  // ── Screenshot
  const handleScreenshot = async () => {
    try {
      const html2canvas = (await import('html2canvas')).default
      const el = screenshotRef.current
      const canvas = await html2canvas(el, { backgroundColor: '#0D1117', scale: 2, useCORS: true, logging: false })
      canvas.toBlob(async (blob) => {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
          toast.success('Screenshot tersalin ke clipboard!')
        } catch {
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a'); a.href = url
          a.download = `report_${reportId || 'draft'}_${date}.png`; a.click()
          toast.success('Screenshot didownload!')
        }
      })
    } catch (e) {
      toast.error('Screenshot gagal: ' + e.message)
    }
  }

  // ── Computed
  const slotTotals = useMemo(() =>
    slots.map((_, si) => modelRows.reduce((sum, row) => sum + (Number(row.slots?.[si]?.jumlah) || 0), 0)),
    [modelRows, slots]
  )
  const grandTotal = useMemo(() => computeTotalOutput(modelRows), [modelRows])

  const chartData = useMemo(() =>
    slots.map((s, i) => ({
      slot: s.split('-')[1] || s,
      label: s,
      output: slotTotals[i],
    })),
    [slots, slotTotals]
  )

  const modelSummary = useMemo(() =>
    modelRows.filter(r => r.model).map(r => {
      const qty = r.slots.reduce((s, sl) => s + (Number(sl.jumlah) || 0), 0)
      const yr  = new Date(date).getFullYear()
      const mo  = new Date(date).getMonth() + 1
      const serialRange = (r.seqStart && r.seqEnd && r.code)
        ? formatSerialRangeFull(r.code, yr, mo, r.seqStart, r.seqEnd)
        : '—'
      return { model: r.model, code: r.code, qty, serialRange }
    }),
    [modelRows, date]
  )

  const groupColor = groups[group] || '#F59E0B'

  // ── Slot header labels ("Awal / Akhir / Jml")
  const SubHeaders = () => (
    <tr>
      <th style={{ background: 'var(--bg)', border: '1px solid var(--border)', position: 'sticky', left: 0, zIndex: 2 }} />
      <th style={{ background: 'var(--bg)', border: '1px solid var(--border)' }} />
      <th style={{ background: 'var(--bg)', border: '1px solid var(--border)' }} />
      {slots.map((_, i) => (
        <>
          <th key={`ha${i}`} style={{ background: 'var(--bg)', color: 'var(--muted)', fontSize: 10, padding: 4, border: '1px solid var(--border)', textAlign: 'center', minWidth: 48 }}>Awal</th>
          <th key={`hb${i}`} style={{ background: 'var(--bg)', color: 'var(--muted)', fontSize: 10, padding: 4, border: '1px solid var(--border)', textAlign: 'center', minWidth: 48 }}>Akhir</th>
          <th key={`hj${i}`} style={{ background: 'var(--bg)', color: 'var(--success)', fontSize: 10, padding: 4, border: '1px solid var(--border)', textAlign: 'center', minWidth: 48 }}>Jml</th>
        </>
      ))}
      <th style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderLeft: '2px solid var(--amber)' }} />
      <th style={{ background: 'var(--bg)', border: '1px solid var(--border)' }} />
    </tr>
  )

  return (
    <div style={{ maxWidth: 1440, margin: '0 auto', padding: '16px', paddingBottom: 100 }}>

      {/* ── Offline banner ── */}
      {!isOnline && (
        <div style={{
          background: 'rgba(251,113,133,0.1)', border: '1px solid var(--danger)',
          borderRadius: 8, padding: '8px 14px', marginBottom: 12,
          display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--danger)',
        }}>
          <WifiOff size={13} />
          <span><strong>Offline</strong> — data disimpan lokal, akan sync otomatis saat koneksi kembali.</span>
          {pendingCount > 0 && (
            <span style={{ marginLeft: 'auto', background: 'var(--danger)', color: '#fff', borderRadius: 99, padding: '1px 8px', fontSize: 11 }}>
              {pendingCount} pending
            </span>
          )}
        </div>
      )}

      {/* ── Conflict banner ── */}
      {conflict && (
        <ConflictBanner
          onDismiss={() => setConflict(null)}
          onAccept={acceptConflict}
        />
      )}

      {/* ── Header card ── */}
      <div className="sharp-card" style={{ padding: 16, marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Input Harian
              {shift && line && (
                <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--muted)', fontWeight: 400 }}>
                  Shift {shift} · Line {line} · {dayType}
                </span>
              )}
            </h2>
            {reportId && (
              <div className="mono" style={{ fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>{reportId}</div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <RealtimeBadge />
            <button onClick={handleScreenshot} className="btn btn-ghost" style={{ fontSize: 12 }}>
              <Camera size={13} /> Screenshot
            </button>
          </div>
        </div>

        {/* Form fields */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
          <div>
            <label style={{ fontSize: 11, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>Tanggal</label>
            <input type="date" className="sharp-input" value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>Kode Jam</label>
            <select className="sharp-input" value={jamCode} onChange={e => setJamCode(e.target.value)}>
              <option value="">— Pilih Kode —</option>
              {Object.entries(jamMaster).map(([k, v]) => (
                <option key={k} value={k}>{k} — {v.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>Leader</label>
            <select className="sharp-input" value={leaderName} onChange={e => setLeaderName(e.target.value)}>
              <option value="">— Pilih Leader —</option>
              {leaders.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>Group</label>
            <div style={{ display: 'flex', gap: 5 }}>
              {Object.entries(groups).map(([g, c]) => (
                <button key={g} onClick={() => setGroup(g)} style={{
                  flex: 1, height: 34, borderRadius: 6,
                  background: group === g ? c : 'transparent',
                  border: `2px solid ${c}`,
                  color: group === g ? '#0D1117' : c,
                  fontWeight: 700, fontSize: 12, cursor: 'pointer', transition: 'all 0.15s',
                }}>{g}</button>
              ))}
            </div>
          </div>
        </div>

        {/* Info pills */}
        {jamInfo && (
          <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
            {[
              { k: 'Shift', v: shift }, { k: 'Line', v: line },
              { k: 'Hari', v: dayType }, { k: 'Slots', v: `${slots.length} jam` },
            ].map(({ k, v }) => (
              <span key={k} style={{
                fontSize: 11, padding: '2px 10px', borderRadius: 99,
                background: 'var(--card2)', border: '1px solid var(--border)', color: 'var(--muted)',
              }}>
                {k}: <strong style={{ color: 'var(--text)' }}>{v}</strong>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* ── Production grid ── */}
      {jamCode ? (
        <>
          {/* Desktop grid */}
          {!isMobile ? (
            <div className="sharp-card" style={{ marginBottom: 14, overflowX: 'auto' }}>
              <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Grid Produksi</h3>
                <button onClick={addModelRow} className="btn btn-ghost" style={{ fontSize: 12, padding: '4px 10px' }}>
                  <Plus size={12} /> Tambah Model
                </button>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 12 }}>
                  <thead>
                    <tr>
                      <th style={{ background: 'var(--card2)', color: 'var(--muted)', padding: '7px 10px', textAlign: 'left', fontSize: 10, textTransform: 'uppercase', border: '1px solid var(--border)', minWidth: 180, position: 'sticky', left: 0, zIndex: 2 }}>Model</th>
                      <th style={{ background: 'var(--card2)', color: 'var(--muted)', padding: '7px 6px', fontSize: 10, textTransform: 'uppercase', border: '1px solid var(--border)', textAlign: 'center', minWidth: 64 }}>Seq Awal</th>
                      <th style={{ background: 'var(--card2)', color: 'var(--muted)', padding: '7px 6px', fontSize: 10, textTransform: 'uppercase', border: '1px solid var(--border)', textAlign: 'center', minWidth: 64 }}>Seq Akhir</th>
                      {slots.map((s, i) => (
                        <th key={i} colSpan={3} style={{ background: 'var(--card2)', color: 'var(--text-dim)', padding: '6px 4px', textAlign: 'center', fontSize: 10, border: '1px solid var(--border)', minWidth: 150, borderLeft: i === 0 ? '2px solid var(--border)' : undefined }}>
                          {s}
                        </th>
                      ))}
                      <th style={{ background: 'var(--card2)', color: 'var(--amber)', padding: '7px 10px', fontSize: 10, textTransform: 'uppercase', border: '1px solid var(--border)', textAlign: 'right', borderLeft: '2px solid var(--amber)', minWidth: 70 }}>TOTAL</th>
                      <th style={{ background: 'var(--card2)', border: '1px solid var(--border)', width: 34 }} />
                    </tr>
                    <SubHeaders />
                  </thead>
                  <tbody>
                    {modelRows.map((row, ri) => {
                      const rowTotal = row.slots.reduce((s, sl) => s + (Number(sl.jumlah) || 0), 0)
                      return (
                        <tr key={row.id}>
                          <td style={{ border: '1px solid var(--border)', padding: '3px 6px', position: 'sticky', left: 0, background: 'var(--card)', zIndex: 1 }}>
                            <select
                              style={{ background: 'transparent', border: 'none', color: 'var(--text)', fontSize: 12, width: '100%', cursor: 'pointer', outline: 'none' }}
                              value={row.model}
                              onChange={e => updateRowModel(ri, e.target.value)}
                            >
                              <option value="">— Model —</option>
                              {models.map(m => <option key={m.name + m.code} value={m.name}>{m.name}</option>)}
                            </select>
                          </td>
                          <td style={{ border: '1px solid var(--border)', padding: 3 }}>
                            <input type="number" min="1" inputMode="numeric"
                              style={{ background: 'transparent', border: 'none', color: 'var(--text)', textAlign: 'center', width: '100%', fontSize: 12, fontFamily: 'monospace', padding: '2px 3px' }}
                              value={row.seqStart} onChange={e => updateRowSeq(ri, 'seqStart', e.target.value)} placeholder="1" />
                          </td>
                          <td style={{ border: '1px solid var(--border)', padding: 3 }}>
                            <input type="number" min="1" inputMode="numeric"
                              style={{ background: 'transparent', border: 'none', color: 'var(--text)', textAlign: 'center', width: '100%', fontSize: 12, fontFamily: 'monospace', padding: '2px 3px' }}
                              value={row.seqEnd} onChange={e => updateRowSeq(ri, 'seqEnd', e.target.value)} placeholder="50" />
                          </td>
                          {slots.map((_, si) => (
                            <>
                              <td key={`a${si}`} style={{ border: '1px solid var(--border)', padding: 2 }}>
                                <input type="number" min="0" inputMode="numeric"
                                  style={{ background: 'transparent', border: 'none', color: 'var(--text)', textAlign: 'center', width: '100%', fontSize: 12, fontFamily: 'monospace', padding: 2 }}
                                  value={row.slots?.[si]?.awal || ''}
                                  onChange={e => updateSlot(ri, si, 'awal', e.target.value)} />
                              </td>
                              <td key={`b${si}`} style={{ border: '1px solid var(--border)', padding: 2 }}>
                                <input type="number" min="0" inputMode="numeric"
                                  style={{ background: 'transparent', border: 'none', color: 'var(--text)', textAlign: 'center', width: '100%', fontSize: 12, fontFamily: 'monospace', padding: 2 }}
                                  value={row.slots?.[si]?.akhir || ''}
                                  onChange={e => updateSlot(ri, si, 'akhir', e.target.value)} />
                              </td>
                              <td key={`j${si}`} style={{ border: '1px solid var(--border)', padding: 2, textAlign: 'center' }}>
                                <span style={{ fontWeight: 700, color: 'var(--success)', fontFamily: 'monospace', fontSize: 12 }}>
                                  {row.slots?.[si]?.jumlah || 0}
                                </span>
                              </td>
                            </>
                          ))}
                          <td style={{ border: '1px solid var(--border)', borderLeft: '2px solid var(--amber)', textAlign: 'right', padding: '3px 10px' }}>
                            <span className="mono" style={{ fontWeight: 700, color: 'var(--amber)', fontSize: 13 }}>{fmt(rowTotal)}</span>
                          </td>
                          <td style={{ border: '1px solid var(--border)', textAlign: 'center' }}>
                            <button onClick={() => removeModelRow(ri)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', padding: 3 }}>
                              <Trash2 size={11} />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                    {/* OUTPUT total row */}
                    <tr style={{ background: 'var(--card2)' }}>
                      <td colSpan={3} style={{ border: '1px solid var(--border)', padding: '6px 10px', fontWeight: 700, fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', position: 'sticky', left: 0, background: 'var(--card2)', zIndex: 1 }}>OUTPUT</td>
                      {slots.map((_, si) => (
                        <>
                          <td key={`oa${si}`} style={{ border: '1px solid var(--border)' }} />
                          <td key={`ob${si}`} style={{ border: '1px solid var(--border)' }} />
                          <td key={`oj${si}`} style={{ border: '1px solid var(--border)', textAlign: 'center', fontWeight: 700, color: 'var(--success)', fontFamily: 'monospace' }}>
                            {slotTotals[si] || 0}
                          </td>
                        </>
                      ))}
                      <td style={{ border: '1px solid var(--border)', borderLeft: '2px solid var(--amber)', textAlign: 'right', padding: '6px 10px' }}>
                        <span className="mono" style={{ fontWeight: 800, color: 'var(--amber)', fontSize: 15 }}>{fmt(grandTotal)}</span>
                      </td>
                      <td style={{ border: '1px solid var(--border)' }} />
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* ── Mobile card-per-model layout ── */
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Grid Produksi</h3>
                <button onClick={addModelRow} className="btn btn-ghost" style={{ fontSize: 12, padding: '4px 10px' }}>
                  <Plus size={12} /> Model
                </button>
              </div>
              {modelRows.map((row, ri) => {
                const rowTotal = row.slots.reduce((s, sl) => s + (Number(sl.jumlah) || 0), 0)
                return (
                  <div key={row.id} className="sharp-card" style={{ marginBottom: 10, padding: 14 }}>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' }}>
                      <select
                        className="sharp-input" style={{ flex: 1, fontSize: 13 }}
                        value={row.model}
                        onChange={e => updateRowModel(ri, e.target.value)}
                      >
                        <option value="">— Pilih Model —</option>
                        {models.map(m => <option key={m.name + m.code} value={m.name}>{m.name}</option>)}
                      </select>
                      <button onClick={() => removeModelRow(ri)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', flexShrink: 0 }}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                      <div>
                        <label style={{ fontSize: 10, color: 'var(--muted)', display: 'block', marginBottom: 3 }}>Seq Awal</label>
                        <input type="number" inputMode="numeric" className="sharp-input"
                          value={row.seqStart} onChange={e => updateRowSeq(ri, 'seqStart', e.target.value)} placeholder="1" />
                      </div>
                      <div>
                        <label style={{ fontSize: 10, color: 'var(--muted)', display: 'block', marginBottom: 3 }}>Seq Akhir</label>
                        <input type="number" inputMode="numeric" className="sharp-input"
                          value={row.seqEnd} onChange={e => updateRowSeq(ri, 'seqEnd', e.target.value)} placeholder="50" />
                      </div>
                    </div>
                    {/* Slot label headers */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 50px 50px 50px', gap: 6, marginBottom: 4 }}>
                      <span style={{ fontSize: 10, color: 'var(--muted)' }}>Slot</span>
                      <span style={{ fontSize: 10, color: 'var(--muted)', textAlign: 'center' }}>Awal</span>
                      <span style={{ fontSize: 10, color: 'var(--muted)', textAlign: 'center' }}>Akhir</span>
                      <span style={{ fontSize: 10, color: 'var(--success)', textAlign: 'center' }}>Jml</span>
                    </div>
                    <MobileSlotRow row={row} rowIdx={ri} slots={slots} updateSlot={updateSlot} />
                    <div style={{ marginTop: 8, textAlign: 'right' }}>
                      <span style={{ fontSize: 11, color: 'var(--muted)' }}>Total: </span>
                      <span className="mono" style={{ fontWeight: 800, color: 'var(--amber)', fontSize: 15 }}>{fmt(rowTotal)}</span>
                    </div>
                  </div>
                )
              })}
              {/* Grand total pill */}
              <div style={{ textAlign: 'right', padding: '8px 4px' }}>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>Grand Total: </span>
                <span className="mono" style={{ fontWeight: 800, color: 'var(--amber)', fontSize: 18 }}>{fmt(grandTotal)}</span>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="sharp-card" style={{ padding: 32, textAlign: 'center', color: 'var(--muted)', marginBottom: 14, fontSize: 13 }}>
          ↑ Pilih <strong style={{ color: 'var(--amber)' }}>Kode Jam</strong> untuk membuka grid produksi
        </div>
      )}

      {/* ── Screenshot area ── */}
      <div id="screenshot-area" ref={screenshotRef}>
        {/* Production Output */}
        <div className="sharp-card" style={{ marginBottom: 12 }}>
          <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', background: groupColor + '12', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: groupColor }}>
              PRODUCTION OUTPUT — Group {group}
            </h3>
            <div style={{ fontSize: 11, color: 'var(--muted)' }}>
              {date} · S{shift} · L{line} · {dayType} · <strong>{leaderName}</strong>
            </div>
          </div>
          <table className="sharp-table">
            <thead>
              <tr><th>#</th><th>Model</th><th>Kode</th><th>No Seri</th><th style={{ textAlign: 'right' }}>Qty</th></tr>
            </thead>
            <tbody>
              {modelSummary.length > 0 ? modelSummary.map((m, i) => (
                <tr key={i}>
                  <td style={{ color: 'var(--muted)', fontSize: 11 }}>{i + 1}</td>
                  <td style={{ fontWeight: 500 }}>{m.model}</td>
                  <td className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{m.code}</td>
                  <td className="mono" style={{ fontSize: 11 }}>{m.serialRange}</td>
                  <td style={{ textAlign: 'right' }}>
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--success)' }}>{fmt(m.qty)}</span>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)', padding: 20, fontSize: 12 }}>Belum ada data produksi</td></tr>
              )}
            </tbody>
            <tfoot>
              <tr style={{ background: 'var(--card2)' }}>
                <td colSpan={4} style={{ padding: '8px 10px', fontWeight: 700, fontSize: 12, textAlign: 'right' }}>TOTAL</td>
                <td style={{ textAlign: 'right', padding: '8px 10px' }}>
                  <span className="mono" style={{ fontWeight: 800, fontSize: 16, color: 'var(--amber)' }}>{fmt(grandTotal)}</span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Absent + Downtime */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12, marginBottom: 12 }}>
          {/* Absent */}
          <div className="sharp-card">
            <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>ABSENT ({absences.filter(a => a.name).length})</h3>
              <button onClick={addAbsence} className="btn btn-ghost" style={{ padding: '3px 8px', fontSize: 11 }}><Plus size={11} /></button>
            </div>
            <table className="sharp-table">
              <thead><tr><th>Nama</th><th>Alasan</th><th style={{ width: 32 }} /></tr></thead>
              <tbody>
                {absences.map((a, i) => (
                  <tr key={i}>
                    <td>
                      <input className="sharp-input" style={{ border: 'none', background: 'transparent', padding: '2px 4px', fontSize: 13 }}
                        value={a.name} placeholder="Nama operator"
                        onChange={e => updateAbsence(i, 'name', e.target.value)} />
                    </td>
                    <td>
                      <select className="sharp-input" style={{ border: 'none', background: 'transparent', padding: '2px 4px', fontSize: 12 }}
                        value={a.reason} onChange={e => updateAbsence(i, 'reason', e.target.value)}>
                        {ABSENCE_REASONS.map(r => <option key={r}>{r}</option>)}
                      </select>
                    </td>
                    <td><button onClick={() => removeAbsence(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}><Trash2 size={11} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Downtime */}
          <div className="sharp-card">
            <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>DOWNTIME</h3>
              <button onClick={addDowntime} className="btn btn-ghost" style={{ padding: '3px 8px', fontSize: 11 }}><Plus size={11} /></button>
            </div>
            <table className="sharp-table">
              <thead><tr><th>Keterangan</th><th style={{ textAlign: 'right' }}>Durasi (mnt)</th><th style={{ width: 32 }} /></tr></thead>
              <tbody>
                {downtimes.map((d, i) => (
                  <tr key={i}>
                    <td>
                      <input className="sharp-input" style={{ border: 'none', background: 'transparent', padding: '2px 4px', fontSize: 13 }}
                        value={d.desc} placeholder="Keterangan"
                        onChange={e => updateDowntime(i, 'desc', e.target.value)} />
                    </td>
                    <td>
                      <input type="number" min="0" inputMode="numeric"
                        className="sharp-input" style={{ border: 'none', background: 'transparent', padding: '2px 4px', textAlign: 'right', fontSize: 13 }}
                        value={d.duration_min} placeholder="0"
                        onChange={e => updateDowntime(i, 'duration_min', e.target.value)} />
                    </td>
                    <td><button onClick={() => removeDowntime(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}><Trash2 size={11} /></button></td>
                  </tr>
                ))}
                {downtimes.length > 0 && (
                  <tr style={{ background: 'var(--card2)' }}>
                    <td style={{ fontWeight: 600, fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase' }}>Total</td>
                    <td style={{ textAlign: 'right' }}>
                      <span className="mono" style={{ fontWeight: 700, color: 'var(--warning)' }}>
                        {downtimes.reduce((s, d) => s + (Number(d.duration_min) || 0), 0)} mnt
                      </span>
                    </td>
                    <td />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Chart */}
        {chartData.some(d => d.output > 0) && (
          <div className="sharp-card" style={{ padding: 16 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 12, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Production Output by Hour
            </h3>
            <ResponsiveContainer width="100%" height={150}>
              <BarChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="slot" tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }}
                  formatter={(v, _, p) => [fmt(v) + ' unit', p.payload.label]}
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                />
                <Bar dataKey="output" name="Output" fill={groupColor} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <SaveIndicator status={saveStatus} lastSaved={lastSaved} />
    </div>
  )
}
