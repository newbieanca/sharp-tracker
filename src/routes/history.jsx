import { useState, useEffect, useMemo } from 'react'
import { ChevronDown, ChevronUp, Search, Download, FileText, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useSettings } from '../lib/settingsContext'

const fmt = (n) => n?.toLocaleString('id-ID') ?? '0'
const MONTHS_ID = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des']

// ── Export to Excel
async function exportToExcel(reports, groups) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()

  // Sheet 1: Summary
  const summaryData = [
    ['SHARP Production Tracker — WM Division'],
    ['Export: ' + new Date().toLocaleString('id-ID')],
    [],
    ['Tanggal', 'Group', 'Shift', 'Line', 'Hari', 'Leader', 'Total Output', 'Absent', 'Downtime (mnt)'],
    ...reports.map(r => [
      r.date,
      r.group_name,
      `S${r.shift}`,
      `L${r.line}`,
      r.day_type,
      r.leader_name || '-',
      r.total_output || 0,
      (r.absences || []).filter(a => a.name).length,
      (r.downtimes || []).reduce((s, d) => s + (Number(d.duration_min) || 0), 0),
    ]),
    [],
    ['', '', '', '', '', 'TOTAL',
      reports.reduce((s, r) => s + (r.total_output || 0), 0), '', ''],
  ]
  const ws1 = XLSX.utils.aoa_to_sheet(summaryData)
  ws1['!cols'] = [14,8,6,6,12,16,14,8,14].map(w => ({ wch: w }))
  XLSX.utils.book_append_sheet(wb, ws1, 'Summary')

  // Sheet 2: Detail per model
  const detailRows = [
    ['Tanggal', 'Group', 'Shift', 'Line', 'Leader', 'Model', 'Kode', 'No Seri', 'Qty'],
  ]
  reports.forEach(r => {
    (r.models || []).filter(m => m.model).forEach(m => {
      const qty = (m.slots || []).reduce((s, sl) => s + (Number(sl.jumlah) || 0), 0)
      detailRows.push([
        r.date, r.group_name, `S${r.shift}`, `L${r.line}`,
        r.leader_name || '-', m.model, m.code || '-',
        (m.seqStart && m.seqEnd) ? `${m.seqStart}–${m.seqEnd}` : '-',
        qty,
      ])
    })
  })
  const ws2 = XLSX.utils.aoa_to_sheet(detailRows)
  ws2['!cols'] = [14,8,6,6,16,22,8,20,8].map(w => ({ wch: w }))
  XLSX.utils.book_append_sheet(wb, ws2, 'Detail Model')

  // Sheet 3: Absent
  const absRows = [['Tanggal', 'Group', 'Shift', 'Line', 'Leader', 'Nama', 'Alasan']]
  reports.forEach(r => {
    (r.absences || []).filter(a => a.name).forEach(a => {
      absRows.push([r.date, r.group_name, `S${r.shift}`, `L${r.line}`, r.leader_name || '-', a.name, a.reason])
    })
  })
  const ws3 = XLSX.utils.aoa_to_sheet(absRows)
  ws3['!cols'] = [14,8,6,6,16,20,14].map(w => ({ wch: w }))
  XLSX.utils.book_append_sheet(wb, ws3, 'Absent')

  // Sheet 4: Downtime
  const dtRows = [['Tanggal', 'Group', 'Shift', 'Line', 'Leader', 'Keterangan', 'Durasi (mnt)']]
  reports.forEach(r => {
    (r.downtimes || []).filter(d => d.desc).forEach(d => {
      dtRows.push([r.date, r.group_name, `S${r.shift}`, `L${r.line}`, r.leader_name || '-', d.desc, Number(d.duration_min) || 0])
    })
  })
  const ws4 = XLSX.utils.aoa_to_sheet(dtRows)
  ws4['!cols'] = [14,8,6,6,16,30,12].map(w => ({ wch: w }))
  XLSX.utils.book_append_sheet(wb, ws4, 'Downtime')

  const fname = `SHARP_WM_${new Date().toISOString().slice(0,10)}.xlsx`
  XLSX.writeFile(wb, fname)
}

// ── Print preview modal for single report
function PrintModal({ report, groups, onClose }) {
  if (!report) return null
  const models   = (report.models   || []).filter(m => m.model)
  const absences = (report.absences || []).filter(a => a.name)
  const downtimes= (report.downtimes|| []).filter(d => d.desc)
  const total    = report.total_output || 0
  const groupColor = groups[report.group_name] || '#F59E0B'

  const handlePrint = () => window.print()

  return (
    <div style={{
      position:'fixed', inset:0, background:'rgba(0,0,0,0.75)',
      zIndex:1000, display:'flex', alignItems:'flex-start', justifyContent:'center',
      padding:'20px', overflowY:'auto',
    }}>
      <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:10, width:'100%', maxWidth:800, position:'relative' }}>
        {/* Modal header */}
        <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <h3 style={{ margin:0, fontSize:14, fontWeight:700 }}>Preview Laporan</h3>
          <div style={{ display:'flex', gap:8 }}>
            <button className="btn btn-primary" onClick={handlePrint} style={{ fontSize:12, padding:'5px 12px' }}>
              <FileText size={12} /> Print / PDF
            </button>
            <button className="btn btn-ghost" onClick={onClose} style={{ padding:'5px 8px' }}>
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Report content */}
        <div id="print-area" style={{ padding:24 }}>
          {/* Kop */}
          <div style={{ borderBottom:`3px solid ${groupColor}`, paddingBottom:12, marginBottom:16, display:'flex', justifyContent:'space-between', alignItems:'flex-end' }}>
            <div>
              <div style={{ fontSize:11, color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.08em' }}>PT Sharp Electronics Indonesia</div>
              <div style={{ fontSize:18, fontWeight:800, letterSpacing:'-0.02em' }}>LAPORAN PRODUKSI HARIAN</div>
              <div style={{ fontSize:12, color:'var(--muted)' }}>WM Division · Karawang Factory</div>
            </div>
            <div style={{ textAlign:'right' }}>
              <div style={{ fontSize:22, fontWeight:800, color:groupColor, fontFamily:'monospace' }}>GROUP {report.group_name}</div>
              <div style={{ fontSize:12, color:'var(--muted)' }}>{report.date} · Shift {report.shift} · Line {report.line}</div>
            </div>
          </div>

          {/* Meta row */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:16 }}>
            {[
              { label:'Leader',    value: report.leader_name || '-' },
              { label:'Hari',      value: report.day_type },
              { label:'Shift',     value: `Shift ${report.shift}` },
              { label:'Line',      value: `Line ${report.line}` },
            ].map(({ label, value }) => (
              <div key={label} style={{ background:'var(--card2)', borderRadius:6, padding:'8px 12px' }}>
                <div style={{ fontSize:10, color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.06em' }}>{label}</div>
                <div style={{ fontSize:13, fontWeight:700, marginTop:2 }}>{value}</div>
              </div>
            ))}
          </div>

          {/* Production output */}
          <div style={{ marginBottom:14 }}>
            <div style={{ fontSize:11, fontWeight:700, color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:6 }}>Production Output</div>
            <table className="sharp-table" style={{ fontSize:12 }}>
              <thead>
                <tr>
                  <th>#</th><th>Model</th><th>Kode</th><th>No Seri</th>
                  <th style={{ textAlign:'right' }}>Qty</th>
                </tr>
              </thead>
              <tbody>
                {models.map((m, i) => {
                  const qty = (m.slots || []).reduce((s, sl) => s + (Number(sl.jumlah) || 0), 0)
                  const serial = (m.seqStart && m.seqEnd && m.code)
                    ? `${m.code}${String(new Date(report.date).getFullYear()).slice(-2)}${String.fromCharCode(64+new Date(report.date).getMonth()+1)}${String(m.seqStart).padStart(6,'0')}–${String(m.seqEnd).padStart(6,'0')}`
                    : '-'
                  return (
                    <tr key={i}>
                      <td style={{ color:'var(--muted)' }}>{i+1}</td>
                      <td style={{ fontWeight:500 }}>{m.model}</td>
                      <td style={{ fontFamily:'monospace', color:'var(--muted)' }}>{m.code}</td>
                      <td style={{ fontFamily:'monospace', fontSize:11 }}>{serial}</td>
                      <td style={{ textAlign:'right', fontWeight:700, color:'var(--success)', fontFamily:'monospace' }}>{fmt(qty)}</td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr style={{ background:'var(--card2)' }}>
                  <td colSpan={4} style={{ textAlign:'right', fontWeight:700, padding:'8px 10px' }}>TOTAL</td>
                  <td style={{ textAlign:'right', padding:'8px 10px', fontFamily:'monospace', fontWeight:800, fontSize:16, color:groupColor }}>{fmt(total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Absent + Downtime side by side */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:14 }}>
            <div>
              <div style={{ fontSize:11, fontWeight:700, color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:6 }}>
                Absent ({absences.length})
              </div>
              {absences.length === 0 ? (
                <div style={{ fontSize:12, color:'var(--muted)', padding:'8px 0' }}>Tidak ada</div>
              ) : (
                <table className="sharp-table" style={{ fontSize:12 }}>
                  <thead><tr><th>Nama</th><th>Alasan</th></tr></thead>
                  <tbody>
                    {absences.map((a, i) => (
                      <tr key={i}><td>{a.name}</td><td style={{ color:'var(--muted)' }}>{a.reason}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div>
              <div style={{ fontSize:11, fontWeight:700, color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:6 }}>
                Downtime ({downtimes.length})
              </div>
              {downtimes.length === 0 ? (
                <div style={{ fontSize:12, color:'var(--muted)', padding:'8px 0' }}>Tidak ada</div>
              ) : (
                <table className="sharp-table" style={{ fontSize:12 }}>
                  <thead><tr><th>Keterangan</th><th style={{ textAlign:'right' }}>Durasi</th></tr></thead>
                  <tbody>
                    {downtimes.map((d, i) => (
                      <tr key={i}>
                        <td>{d.desc}</td>
                        <td style={{ textAlign:'right', fontFamily:'monospace', color:'var(--warning)' }}>{d.duration_min} mnt</td>
                      </tr>
                    ))}
                    <tr style={{ background:'var(--card2)' }}>
                      <td style={{ fontWeight:600 }}>Total</td>
                      <td style={{ textAlign:'right', fontFamily:'monospace', fontWeight:700, color:'var(--warning)' }}>
                        {downtimes.reduce((s, d) => s + (Number(d.duration_min) || 0), 0)} mnt
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Signature area */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:16, marginTop:24, borderTop:'1px solid var(--border)', paddingTop:16 }}>
            {['Dibuat oleh', 'Diketahui', 'Disetujui'].map(label => (
              <div key={label} style={{ textAlign:'center' }}>
                <div style={{ height:60, borderBottom:'1px solid var(--border)', marginBottom:8 }}></div>
                <div style={{ fontSize:11, color:'var(--muted)' }}>{label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Print styles injected */}
      <style>{`
        @media print {
          body > * { display: none !important; }
          #print-area { display: block !important; }
          #print-area { color: #000 !important; background: #fff !important; }
          .sharp-table th, .sharp-table td { color: #000 !important; border-color: #ccc !important; }
        }
      `}</style>
    </div>
  )
}

// ── Expanded row detail
function ExpandedReport({ report, groups, onPrint }) {
  const models    = (report.models   || []).filter(m => m.model)
  const absences  = (report.absences || []).filter(a => a.name)
  const downtimes = (report.downtimes|| []).filter(d => d.desc)

  return (
    <div style={{ padding:16, background:'var(--bg)', borderTop:'1px solid var(--border)' }}>
      <div style={{ display:'flex', justifyContent:'flex-end', marginBottom:12 }}>
        <button className="btn btn-ghost" style={{ fontSize:12 }} onClick={onPrint}>
          <FileText size={13} /> Lihat / Print Laporan
        </button>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'2fr 1fr 1fr', gap:16 }}>
        {/* Models */}
        <div>
          <div style={{ fontSize:11, color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:8, fontWeight:600 }}>
            Production Output
          </div>
          <table className="sharp-table">
            <thead><tr><th>Model</th><th>Kode</th><th style={{ textAlign:'right' }}>Qty</th></tr></thead>
            <tbody>
              {models.length === 0 && (
                <tr><td colSpan={3} style={{ color:'var(--muted)', fontSize:12 }}>—</td></tr>
              )}
              {models.map((m, i) => {
                const qty = (m.slots || []).reduce((s, sl) => s + (Number(sl.jumlah) || 0), 0)
                return (
                  <tr key={i}>
                    <td style={{ fontSize:12 }}>{m.model}</td>
                    <td className="mono" style={{ fontSize:11, color:'var(--muted)' }}>{m.code}</td>
                    <td style={{ textAlign:'right' }}>
                      <span className="mono" style={{ fontWeight:700, color:'var(--success)' }}>{fmt(qty)}</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Absences */}
        <div>
          <div style={{ fontSize:11, color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:8, fontWeight:600 }}>
            Absent ({absences.length})
          </div>
          {absences.length === 0 ? <p style={{ fontSize:12, color:'var(--muted)' }}>—</p> : (
            <div style={{ display:'flex', flexDirection:'column', gap:5 }}>
              {absences.map((a, i) => (
                <div key={i} style={{ fontSize:12, display:'flex', justifyContent:'space-between', gap:8 }}>
                  <span>{a.name}</span>
                  <span style={{ color:'var(--muted)', flexShrink:0 }}>{a.reason}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Downtimes */}
        <div>
          <div style={{ fontSize:11, color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:8, fontWeight:600 }}>
            Downtime ({downtimes.length})
          </div>
          {downtimes.length === 0 ? <p style={{ fontSize:12, color:'var(--muted)' }}>—</p> : (
            <div style={{ display:'flex', flexDirection:'column', gap:5 }}>
              {downtimes.map((d, i) => (
                <div key={i} style={{ fontSize:12, display:'flex', justifyContent:'space-between', gap:8 }}>
                  <span style={{ flex:1 }}>{d.desc}</span>
                  <span className="mono" style={{ color:'var(--warning)', flexShrink:0 }}>{d.duration_min}m</span>
                </div>
              ))}
              <div style={{ borderTop:'1px solid var(--border)', paddingTop:4, marginTop:2, display:'flex', justifyContent:'space-between', fontSize:12, fontWeight:700 }}>
                <span>Total</span>
                <span className="mono" style={{ color:'var(--warning)' }}>
                  {downtimes.reduce((s, d) => s + (Number(d.duration_min) || 0), 0)}m
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Main component
export default function HistoryPage() {
  const { settings } = useSettings()
  const groups = settings.groups || {}

  const [reports,     setReports]     = useState([])
  const [loading,     setLoading]     = useState(true)
  const [expanded,    setExpanded]    = useState(null)
  const [printReport, setPrintReport] = useState(null)
  const [search,      setSearch]      = useState('')
  const [filterGroup, setFilterGroup] = useState('')
  const [filterMonth, setFilterMonth] = useState('')
  const [page,        setPage]        = useState(0)
  const [exporting,   setExporting]   = useState(false)
  const PER_PAGE = 30

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      const { data } = await supabase
        .from('reports')
        .select('*')
        .order('date', { ascending: false })
        .limit(500)
      setReports(data || [])
      setLoading(false)
    }
    load()
  }, [])

  // Available months from data
  const availableMonths = useMemo(() => {
    const set = new Set(reports.map(r => r.date?.slice(0,7)).filter(Boolean))
    return [...set].sort().reverse()
  }, [reports])

  const filtered = useMemo(() => reports.filter(r => {
    if (filterGroup && r.group_name !== filterGroup) return false
    if (filterMonth && !r.date?.startsWith(filterMonth)) return false
    if (search) {
      const s = search.toLowerCase()
      if (!r.date?.includes(s) &&
          !r.leader_name?.toLowerCase().includes(s) &&
          !r.group_name?.toLowerCase().includes(s)) return false
    }
    return true
  }), [reports, filterGroup, filterMonth, search])

  const pageData    = filtered.slice(page * PER_PAGE, (page + 1) * PER_PAGE)
  const totalPages  = Math.ceil(filtered.length / PER_PAGE)
  const totalOutput = filtered.reduce((s, r) => s + (r.total_output || 0), 0)

  const handleExport = async () => {
    setExporting(true)
    await exportToExcel(filtered, groups)
    setExporting(false)
  }

  return (
    <div style={{ maxWidth:1440, margin:'0 auto', padding:'20px 16px' }}>
      {/* Header */}
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:16, flexWrap:'wrap', gap:12 }}>
        <div>
          <h1 style={{ fontSize:20, fontWeight:700, margin:0 }}>Histori Laporan</h1>
          <p style={{ color:'var(--muted)', fontSize:12, margin:'4px 0 0' }}>
            {filtered.length} laporan · Total output: <strong style={{ color:'var(--amber)' }}>{fmt(totalOutput)}</strong> unit
          </p>
        </div>
        <button
          className="btn btn-primary"
          onClick={handleExport}
          disabled={exporting || filtered.length === 0}
        >
          <Download size={13} />
          {exporting ? 'Mengekspor...' : `Export Excel (${filtered.length})`}
        </button>
      </div>

      {/* Filters */}
      <div style={{ display:'flex', gap:8, marginBottom:16, flexWrap:'wrap' }}>
        <div style={{ position:'relative', flex:'1 1 200px' }}>
          <Search size={13} style={{ position:'absolute', left:9, top:'50%', transform:'translateY(-50%)', color:'var(--muted)', pointerEvents:'none' }} />
          <input
            className="sharp-input"
            style={{ paddingLeft:28 }}
            placeholder="Cari tanggal, leader, group..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0) }}
          />
        </div>
        <select
          className="sharp-input" style={{ width:'auto', minWidth:130 }}
          value={filterGroup}
          onChange={e => { setFilterGroup(e.target.value); setPage(0) }}
        >
          <option value="">Semua Group</option>
          {Object.keys(groups).map(g => <option key={g} value={g}>Group {g}</option>)}
        </select>
        <select
          className="sharp-input" style={{ width:'auto', minWidth:140 }}
          value={filterMonth}
          onChange={e => { setFilterMonth(e.target.value); setPage(0) }}
        >
          <option value="">Semua Bulan</option>
          {availableMonths.map(m => {
            const [y, mo] = m.split('-')
            return <option key={m} value={m}>{MONTHS_ID[parseInt(mo)-1]} {y}</option>
          })}
        </select>
      </div>

      {/* Table */}
      <div className="sharp-card">
        {loading ? (
          <div style={{ padding:40, textAlign:'center', color:'var(--muted)' }}>
            <div className="spinner" style={{ margin:'0 auto 12px', width:24, height:24 }} />
            Memuat data...
          </div>
        ) : (
          <>
            <div style={{ overflowX:'auto' }}>
              <table className="sharp-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Group</th>
                    <th>Shift</th>
                    <th>Line</th>
                    <th>Hari</th>
                    <th>Leader</th>
                    <th style={{ textAlign:'center' }}>Absent</th>
                    <th style={{ textAlign:'right' }}>Downtime</th>
                    <th style={{ textAlign:'right' }}>Output</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {pageData.map(r => {
                    const isOpen   = expanded === r.id
                    const absCount = (r.absences  || []).filter(a => a.name).length
                    const dtTotal  = (r.downtimes || []).reduce((s, d) => s + (Number(d.duration_min) || 0), 0)
                    const gc       = groups[r.group_name] || '#7D8590'
                    return (
                      <>
                        <tr
                          key={r.id}
                          style={{ cursor:'pointer', transition:'background 0.1s' }}
                          onClick={() => setExpanded(isOpen ? null : r.id)}
                        >
                          <td className="mono" style={{ fontSize:12 }}>{r.date}</td>
                          <td>
                            <span className="badge" style={{ background: gc + '22', color: gc }}>{r.group_name}</span>
                          </td>
                          <td style={{ color:'var(--muted)', fontSize:12 }}>S{r.shift}</td>
                          <td style={{ color:'var(--muted)', fontSize:12 }}>L{r.line}</td>
                          <td style={{ fontSize:11, color:'var(--muted)' }}>{r.day_type}</td>
                          <td style={{ fontSize:12 }}>{r.leader_name || '—'}</td>
                          <td style={{ textAlign:'center' }}>
                            {absCount > 0 && (
                              <span className="badge" style={{ background:'rgba(251,113,133,0.15)', color:'var(--danger)' }}>{absCount}</span>
                            )}
                          </td>
                          <td style={{ textAlign:'right' }}>
                            {dtTotal > 0 && (
                              <span className="mono" style={{ fontSize:11, color:'var(--warning)' }}>{dtTotal}m</span>
                            )}
                          </td>
                          <td style={{ textAlign:'right' }}>
                            <span className="mono" style={{ fontWeight:700, color:'var(--success)' }}>{fmt(r.total_output)}</span>
                          </td>
                          <td style={{ textAlign:'center', color:'var(--muted)' }}>
                            {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr key={r.id + '_exp'}>
                            <td colSpan={10} style={{ padding:0 }}>
                              <ExpandedReport
                                report={r}
                                groups={groups}
                                onPrint={() => setPrintReport(r)}
                              />
                            </td>
                          </tr>
                        )}
                      </>
                    )
                  })}
                  {pageData.length === 0 && (
                    <tr>
                      <td colSpan={10} style={{ textAlign:'center', padding:40, color:'var(--muted)' }}>
                        {loading ? 'Memuat...' : 'Tidak ada laporan ditemukan'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer: pagination + total */}
            <div style={{
              padding:'10px 16px', borderTop:'1px solid var(--border)',
              display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:8,
            }}>
              <span style={{ fontSize:12, color:'var(--muted)' }}>
                Total output (filter): <strong style={{ color:'var(--amber)' }}>{fmt(totalOutput)}</strong> unit
              </span>
              {totalPages > 1 && (
                <div style={{ display:'flex', gap:6, alignItems:'center' }}>
                  <button className="btn btn-ghost" style={{ padding:'4px 10px' }} disabled={page === 0} onClick={() => setPage(p => p-1)}>←</button>
                  <span style={{ fontSize:12, color:'var(--muted)', minWidth:80, textAlign:'center' }}>
                    {page+1} / {totalPages}
                  </span>
                  <button className="btn btn-ghost" style={{ padding:'4px 10px' }} disabled={page >= totalPages-1} onClick={() => setPage(p => p+1)}>→</button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Print modal */}
      {printReport && (
        <PrintModal
          report={printReport}
          groups={groups}
          onClose={() => setPrintReport(null)}
        />
      )}
    </div>
  )
}
