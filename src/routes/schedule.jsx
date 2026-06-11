import { useState, useEffect, useMemo } from 'react'
import { Save, ChevronLeft, ChevronRight, TrendingUp, CheckCircle2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useSettings } from '../lib/settingsContext'

const fmt = (n) => n?.toLocaleString('id-ID') ?? '0'
const MONTHS_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember']

export default function SchedulePage() {
  const { settings } = useSettings()
  const models = settings.models || []

  const today = new Date()
  const [year,     setYear]    = useState(today.getFullYear())
  const [month,    setMonth]   = useState(today.getMonth() + 1)
  const [rows,     setRows]    = useState([])
  const [actuals,  setActuals] = useState({})
  const [saving,   setSaving]  = useState(false)
  const [saved,    setSaved]   = useState(false)
  const [loading,  setLoading] = useState(true)
  const [showZero, setShowZero]= useState(false)

  const scheduleId = `${year}-${String(month).padStart(2,'0')}`

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      const start = `${year}-${String(month).padStart(2,'0')}-01`
      const end   = `${year}-${String(month).padStart(2,'0')}-31`

      const [schRes, repRes] = await Promise.all([
        supabase.from('schedules').select('*').eq('id', scheduleId).single(),
        supabase.from('reports').select('models,total_output').gte('date', start).lte('date', end),
      ])

      // Build actuals map from reports
      const actMap = {}
      ;(repRes.data || []).forEach(r => {
        (r.models || []).forEach(m => {
          if (!m.model) return
          const qty = (m.slots || []).reduce((s, sl) => s + (Number(sl.jumlah) || 0), 0)
          actMap[m.model] = (actMap[m.model] || 0) + qty
        })
      })
      setActuals(actMap)

      if (schRes.data?.models?.length) {
        // Merge any new models not in saved schedule
        const savedNames = new Set(schRes.data.models.map(m => m.model))
        const extra = models
          .filter(m => !savedNames.has(m.name))
          .map(m => ({ model: m.name, code: m.code, target_qty: 0 }))
        setRows([...schRes.data.models, ...extra])
      } else {
        setRows(models.map(m => ({ model: m.name, code: m.code, target_qty: 0 })))
      }
      setLoading(false)
    }
    load()
  }, [scheduleId, models.length])

  const updateTarget = (i, val) =>
    setRows(r => r.map((row, ri) => ri !== i ? row : { ...row, target_qty: Number(val) || 0 }))

  const save = async () => {
    setSaving(true)
    await supabase.from('schedules').upsert({ id: scheduleId, year, month, models: rows })
    setSaving(false); setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  const prev = () => { if (month === 1) { setYear(y=>y-1); setMonth(12) } else setMonth(m=>m-1) }
  const next = () => { if (month === 12) { setYear(y=>y+1); setMonth(1) } else setMonth(m=>m+1) }

  const activeRows  = rows.filter(r => r.target_qty > 0)
  const displayRows = showZero ? rows : activeRows
  const totalTarget = rows.reduce((s, r) => s + (r.target_qty || 0), 0)
  const totalActual = activeRows.reduce((s, r) => s + (actuals[r.model] || 0), 0)
  const overallPct  = totalTarget > 0 ? Math.round(totalActual / totalTarget * 100) : 0

  // Stats
  const modelsOnTarget = activeRows.filter(r => (actuals[r.model] || 0) >= r.target_qty).length
  const modelsBehind   = activeRows.length - modelsOnTarget

  return (
    <div style={{ maxWidth:1000, margin:'0 auto', padding:'20px 16px' }}>
      {/* Header */}
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20, flexWrap:'wrap', gap:12 }}>
        <div>
          <h1 style={{ fontSize:20, fontWeight:700, margin:0 }}>Jadwal Produksi</h1>
          <p style={{ color:'var(--muted)', fontSize:12, margin:'4px 0 0' }}>Target output bulanan per model</p>
        </div>
        <div style={{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
          <button className="btn btn-ghost" onClick={prev} style={{ padding:'6px 10px' }}><ChevronLeft size={14} /></button>
          <span style={{ fontSize:14, fontWeight:600, minWidth:150, textAlign:'center' }}>
            {MONTHS_ID[month-1]} {year}
          </span>
          <button className="btn btn-ghost" onClick={next} style={{ padding:'6px 10px' }}><ChevronRight size={14} /></button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>
            <Save size={13} />
            {saving ? 'Menyimpan...' : saved ? '✓ Tersimpan' : 'Simpan ke Cloud'}
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))', gap:12, marginBottom:20 }}>
        <div className="stat-card">
          <div className="stat-label">Total Target</div>
          <div className="stat-value" style={{ color:'var(--amber)' }}>{fmt(totalTarget)}</div>
          <div style={{ fontSize:11, color:'var(--muted)', marginTop:4 }}>{activeRows.length} model aktif</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Realisasi</div>
          <div className="stat-value" style={{ color: overallPct >= 100 ? 'var(--success)' : 'var(--sky)' }}>{fmt(totalActual)}</div>
          <div style={{ fontSize:11, color:'var(--muted)', marginTop:4 }}>{overallPct}% dari target</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Mencapai Target</div>
          <div className="stat-value" style={{ color:'var(--success)' }}>{modelsOnTarget}</div>
          <div style={{ fontSize:11, color:'var(--muted)', marginTop:4 }}>model</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Belum Tercapai</div>
          <div className="stat-value" style={{ color: modelsBehind > 0 ? 'var(--danger)' : 'var(--muted)' }}>{modelsBehind}</div>
          <div style={{ fontSize:11, color:'var(--muted)', marginTop:4 }}>model</div>
        </div>
      </div>

      {/* Overall progress bar */}
      {totalTarget > 0 && (
        <div className="sharp-card" style={{ padding:'12px 20px', marginBottom:16 }}>
          <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:8 }}>
            <span style={{ fontWeight:600 }}>Progress Keseluruhan</span>
            <span style={{ fontFamily:'monospace', color: overallPct >= 100 ? 'var(--success)' : 'var(--amber)', fontWeight:700 }}>
              {overallPct}%
            </span>
          </div>
          <div style={{ height:10, background:'var(--card2)', borderRadius:5, overflow:'hidden' }}>
            <div style={{
              height:'100%',
              width:`${Math.min(overallPct,100)}%`,
              background: overallPct >= 100
                ? 'var(--success)'
                : `linear-gradient(90deg, var(--amber) 0%, #F97316 100%)`,
              borderRadius:5,
              transition:'width 0.6s',
            }} />
          </div>
        </div>
      )}

      {/* Table */}
      <div className="sharp-card">
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:8 }}>
          <span style={{ fontSize:12, color:'var(--muted)' }}>
            {showZero ? `${rows.length} model` : `${activeRows.length} model aktif`}
          </span>
          <label style={{ display:'flex', alignItems:'center', gap:6, cursor:'pointer', fontSize:12, color:'var(--muted)' }}>
            <input type="checkbox" checked={showZero} onChange={e => setShowZero(e.target.checked)} />
            Tampilkan model target 0
          </label>
        </div>

        {loading ? (
          <div style={{ padding:40, textAlign:'center', color:'var(--muted)' }}>
            <div className="spinner" style={{ margin:'0 auto 12px', width:20, height:20 }} />
          </div>
        ) : (
          <div style={{ overflowX:'auto', maxHeight:'55vh', overflowY:'auto' }}>
            <table className="sharp-table">
              <thead>
                <tr>
                  <th style={{ width:40 }}>#</th>
                  <th>Model</th>
                  <th>Kode</th>
                  <th style={{ textAlign:'right', minWidth:100 }}>Target</th>
                  <th style={{ textAlign:'right', minWidth:100 }}>Realisasi</th>
                  <th style={{ minWidth:160 }}>Progress</th>
                  <th style={{ textAlign:'right', width:60 }}>%</th>
                </tr>
              </thead>
              <tbody>
                {displayRows.map((r, i) => {
                  const actual = actuals[r.model] || 0
                  const pct    = r.target_qty > 0 ? Math.min(Math.round(actual / r.target_qty * 100), 100) : 0
                  const over   = r.target_qty > 0 && actual >= r.target_qty
                  return (
                    <tr key={i} style={{ opacity: r.target_qty === 0 ? 0.5 : 1 }}>
                      <td style={{ color:'var(--muted)', fontSize:11 }}>{i+1}</td>
                      <td style={{ fontSize:12, fontWeight: r.target_qty > 0 ? 500 : 400 }}>
                        {over && <CheckCircle2 size={11} color="var(--success)" style={{ marginRight:5, verticalAlign:'middle' }} />}
                        {r.model}
                      </td>
                      <td className="mono" style={{ fontSize:11, color:'var(--muted)' }}>{r.code}</td>
                      <td style={{ textAlign:'right' }}>
                        <input
                          type="number" min="0"
                          style={{
                            background:'transparent', border:'none',
                            color: r.target_qty > 0 ? 'var(--amber)' : 'var(--muted)',
                            textAlign:'right', width:90, fontSize:13, fontFamily:'monospace',
                            fontWeight: r.target_qty > 0 ? 700 : 400, padding:'2px 4px',
                          }}
                          value={r.target_qty || ''}
                          placeholder="0"
                          onChange={e => updateTarget(i, e.target.value)}
                        />
                      </td>
                      <td style={{ textAlign:'right' }}>
                        <span className="mono" style={{
                          fontSize:13, fontWeight: actual > 0 ? 700 : 400,
                          color: over ? 'var(--success)' : actual > 0 ? 'var(--sky)' : 'var(--muted)',
                        }}>
                          {fmt(actual)}
                        </span>
                      </td>
                      <td style={{ paddingLeft:8, paddingRight:8 }}>
                        {r.target_qty > 0 && (
                          <div style={{ height:5, background:'var(--card2)', borderRadius:3, overflow:'hidden' }}>
                            <div style={{
                              height:'100%', width:`${pct}%`,
                              background: over ? 'var(--success)' : 'var(--amber)',
                              borderRadius:3, transition:'width 0.4s',
                            }} />
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign:'right' }}>
                        {r.target_qty > 0 && (
                          <span style={{ fontSize:11, fontFamily:'monospace', color: over ? 'var(--success)' : 'var(--muted)' }}>
                            {pct}%
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr style={{ background:'var(--card2)' }}>
                  <td colSpan={3} style={{ padding:'8px 10px', fontWeight:600, textAlign:'right', color:'var(--muted)', fontSize:12 }}>TOTAL</td>
                  <td style={{ textAlign:'right', padding:'8px 4px' }}>
                    <span className="mono" style={{ fontWeight:800, color:'var(--amber)', fontSize:15 }}>{fmt(totalTarget)}</span>
                  </td>
                  <td style={{ textAlign:'right', padding:'8px 10px' }}>
                    <span className="mono" style={{ fontWeight:800, color: overallPct >= 100 ? 'var(--success)' : 'var(--sky)', fontSize:15 }}>{fmt(totalActual)}</span>
                  </td>
                  <td colSpan={2} style={{ padding:'8px 10px' }}>
                    <span style={{ fontSize:12, fontFamily:'monospace', color: overallPct >= 100 ? 'var(--success)' : 'var(--amber)', fontWeight:700 }}>
                      {overallPct}%
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
