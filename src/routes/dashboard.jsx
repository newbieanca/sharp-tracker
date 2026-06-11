import { useState, useEffect, useMemo } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
  LineChart, Line,
} from 'recharts'
import { TrendingUp, Users, Activity, Target, AlertTriangle } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useSettings } from '../lib/settingsContext'

const fmt = (n) => n?.toLocaleString('id-ID') ?? '0'
const TODAY = new Date()
const MONTHS_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember']

// ── Custom tooltip
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="sharp-card" style={{ padding:'10px 14px', fontSize:12, minWidth:120 }}>
      <div style={{ color:'var(--muted)', marginBottom:6, fontSize:11 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ display:'flex', justifyContent:'space-between', gap:16, color: p.color }}>
          <span style={{ color:'var(--muted)' }}>{p.name}</span>
          <span style={{ fontWeight:700, fontFamily:'monospace' }}>{fmt(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

// ── Stat card
function StatCard({ label, value, unit, color, icon: Icon, sub, trend }) {
  return (
    <div className="stat-card">
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
        <div style={{ flex:1 }}>
          <div className="stat-label">{label}</div>
          <div className="stat-value" style={{ color }}>
            {fmt(value)}
            {unit && <span style={{ fontSize:14, color:'var(--muted)', marginLeft:4 }}>{unit}</span>}
          </div>
          {sub && <div style={{ fontSize:11, color:'var(--muted)', marginTop:4 }}>{sub}</div>}
        </div>
        {Icon && (
          <div style={{ width:40, height:40, borderRadius:8, background: color + '20', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
            <Icon size={18} color={color} />
          </div>
        )}
      </div>
      {trend !== undefined && (
        <div style={{ marginTop:10, height:4, background:'var(--card2)', borderRadius:2 }}>
          <div style={{ height:'100%', width:`${Math.min(trend,100)}%`, background:color, borderRadius:2, transition:'width 0.5s' }} />
        </div>
      )}
    </div>
  )
}

// ── Progress bar row
function ProgressRow({ model, actual, target, color }) {
  const pct = target > 0 ? Math.min(Math.round(actual / target * 100), 100) : 0
  const over = target > 0 && actual > target
  return (
    <div style={{ marginBottom:10 }}>
      <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:3 }}>
        <span style={{ flex:1, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', marginRight:8 }}>{model}</span>
        <span style={{ flexShrink:0, color: over ? 'var(--success)' : 'var(--text)', fontFamily:'monospace', fontWeight:over?700:400 }}>
          {fmt(actual)} <span style={{ color:'var(--muted)', fontWeight:400 }}>/ {fmt(target)}</span>
        </span>
      </div>
      <div style={{ height:5, background:'var(--card2)', borderRadius:3, overflow:'hidden' }}>
        <div style={{
          height:'100%', width:`${pct}%`,
          background: over ? 'var(--success)' : color,
          borderRadius:3, transition:'width 0.5s',
        }} />
      </div>
    </div>
  )
}

export default function DashboardPage({ activeGroup }) {
  const { settings } = useSettings()
  const groups = settings.groups || {}

  const [reports,   setReports]   = useState([])
  const [schedule,  setSchedule]  = useState(null)
  const [loading,   setLoading]   = useState(true)
  const [filterGroup, setFilterGroup] = useState('')
  const [filterLine,  setFilterLine]  = useState('')
  const [filterShift, setFilterShift] = useState('')

  const year  = TODAY.getFullYear()
  const month = TODAY.getMonth() + 1
  const scheduleId = `${year}-${String(month).padStart(2,'0')}`

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      const start = `${year}-${String(month).padStart(2,'0')}-01`
      const end   = `${year}-${String(month).padStart(2,'0')}-31`

      const [repRes, schRes] = await Promise.all([
        supabase.from('reports').select('*').gte('date', start).lte('date', end).order('date'),
        supabase.from('schedules').select('*').eq('id', scheduleId).single(),
      ])
      setReports(repRes.data || [])
      setSchedule(schRes.data || null)
      setLoading(false)
    }
    load()

    // Realtime
    const ch = supabase.channel('dashboard_rt')
      .on('postgres_changes', { event:'*', schema:'public', table:'reports' }, load)
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [])

  // Filtered reports
  const filtered = useMemo(() => reports.filter(r => {
    if (filterGroup && r.group_name !== filterGroup) return false
    if (filterLine  && r.line       !== filterLine)  return false
    if (filterShift && String(r.shift) !== filterShift) return false
    return true
  }), [reports, filterGroup, filterLine, filterShift])

  // KPIs
  const totalOutput  = useMemo(() => filtered.reduce((s, r) => s + (r.total_output||0), 0), [filtered])
  const reportCount  = filtered.length
  const todayStr     = TODAY.toISOString().slice(0,10)
  const todayOutput  = useMemo(() => filtered.filter(r => r.date === todayStr).reduce((s,r) => s+(r.total_output||0),0), [filtered])
  const avgPerReport = reportCount ? Math.round(totalOutput / reportCount) : 0
  const totalAbsent  = useMemo(() => filtered.reduce((s,r) => s + (r.absences||[]).filter(a=>a.name).length, 0), [filtered])
  const totalDowntime= useMemo(() => filtered.reduce((s,r) => s + (r.downtimes||[]).reduce((x,d)=>x+(Number(d.duration_min)||0),0), 0), [filtered])

  // Schedule target
  const scheduleTarget = useMemo(() => {
    if (!schedule?.models) return 0
    return schedule.models.reduce((s, m) => s + (m.target_qty || 0), 0)
  }, [schedule])
  const progressPct = scheduleTarget > 0 ? Math.round(totalOutput / scheduleTarget * 100) : 0

  // By-day chart
  const byDayData = useMemo(() => {
    const map = {}
    filtered.forEach(r => {
      const d = r.date?.slice(8) // day "DD"
      if (!map[d]) map[d] = { day: d }
      const g = r.group_name
      map[d][g] = (map[d][g] || 0) + (r.total_output || 0)
      map[d].total = (map[d].total || 0) + (r.total_output || 0)
    })
    return Object.values(map).sort((a,b) => a.day.localeCompare(b.day))
  }, [filtered])

  // Per-model actual vs target
  const modelProgress = useMemo(() => {
    if (!schedule?.models) return []
    const actuals = {}
    filtered.forEach(r => {
      (r.models || []).forEach(m => {
        if (!m.model) return
        const qty = (m.slots||[]).reduce((s,sl) => s+(Number(sl.jumlah)||0), 0)
        actuals[m.model] = (actuals[m.model] || 0) + qty
      })
    })
    return schedule.models
      .filter(m => m.target_qty > 0)
      .map(m => ({ model: m.model, target: m.target_qty, actual: actuals[m.model] || 0 }))
      .sort((a,b) => b.target - a.target)
      .slice(0, 15)
  }, [schedule, filtered])

  // By-group totals
  const byGroupData = useMemo(() => {
    const map = {}
    filtered.forEach(r => {
      const g = r.group_name
      if (!map[g]) map[g] = { group:`Gr ${g}`, output:0, color: groups[g]||'#7D8590' }
      map[g].output += r.total_output || 0
    })
    return Object.values(map).sort((a,b) => b.output - a.output)
  }, [filtered, groups])

  const groupKeys = Object.keys(groups)
  const daysInMonth = new Date(year, month, 0).getDate()
  const daysPassed  = TODAY.getDate()

  return (
    <div style={{ maxWidth:1440, margin:'0 auto', padding:'20px 16px' }}>
      {/* Header */}
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:20, flexWrap:'wrap', gap:12 }}>
        <div>
          <h1 style={{ fontSize:20, fontWeight:700, margin:0 }}>Dashboard Produksi</h1>
          <p style={{ color:'var(--muted)', fontSize:12, margin:'4px 0 0' }}>
            WM Division · {MONTHS_ID[month-1]} {year} · Hari ke-{daysPassed} dari {daysInMonth}
          </p>
        </div>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          {[
            { label:'Semua Group', val:'', key:'group', setter: setFilterGroup, state: filterGroup,
              opts: groupKeys.map(g => ({ v:g, l:`Group ${g}` })) },
            { label:'Semua Line', val:'', key:'line', setter: setFilterLine, state: filterLine,
              opts: [{v:'A',l:'Line A'},{v:'B',l:'Line B'}] },
            { label:'Semua Shift', val:'', key:'shift', setter: setFilterShift, state: filterShift,
              opts: [{v:'1',l:'Shift 1'},{v:'2',l:'Shift 2'},{v:'3',l:'Shift 3'}] },
          ].map(({ label, opts, setter, state }) => (
            <select key={label} className="sharp-input" style={{ width:'auto', minWidth:120 }}
              value={state} onChange={e => setter(e.target.value)}>
              <option value="">{label}</option>
              {opts.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
            </select>
          ))}
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign:'center', padding:60, color:'var(--muted)' }}>
          <div className="spinner" style={{ margin:'0 auto 12px', width:24, height:24 }} />
          Memuat data...
        </div>
      ) : (
        <>
          {/* Target progress banner (if schedule exists) */}
          {scheduleTarget > 0 && (
            <div className="sharp-card" style={{ padding:'14px 20px', marginBottom:16, borderLeft:`3px solid var(--amber)` }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8, flexWrap:'wrap', gap:8 }}>
                <div style={{ fontSize:13, fontWeight:600 }}>
                  Progress Target Bulan Ini
                  <span style={{ marginLeft:8, fontSize:12, fontWeight:400, color:'var(--muted)' }}>
                    (dari jadwal)
                  </span>
                </div>
                <div style={{ fontSize:13, fontFamily:'monospace', fontWeight:700, color: progressPct >= 100 ? 'var(--success)' : 'var(--amber)' }}>
                  {fmt(totalOutput)} / {fmt(scheduleTarget)} unit ({progressPct}%)
                </div>
              </div>
              <div style={{ height:8, background:'var(--card2)', borderRadius:4, overflow:'hidden' }}>
                <div style={{
                  height:'100%',
                  width:`${Math.min(progressPct,100)}%`,
                  background: progressPct >= 100 ? 'var(--success)' : `linear-gradient(90deg, var(--amber), #F97316)`,
                  borderRadius:4, transition:'width 0.6s',
                }} />
              </div>
            </div>
          )}

          {/* Stat cards */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))', gap:12, marginBottom:20 }}>
            <StatCard label="Total Output"   value={totalOutput}  unit="unit" color="var(--amber)"   icon={TrendingUp} sub={`${reportCount} laporan`} trend={progressPct} />
            <StatCard label="Output Hari Ini" value={todayOutput}  unit="unit" color="var(--success)" icon={Activity}   sub={TODAY.toLocaleDateString('id-ID',{day:'2-digit',month:'short'})} />
            <StatCard label="Rata-rata/Laporan" value={avgPerReport} unit="unit" color="var(--sky)"    icon={Target} />
            <StatCard label="Total Absent"   value={totalAbsent}  unit="org"  color="var(--danger)"  icon={Users} />
            <StatCard label="Total Downtime" value={totalDowntime} unit="mnt"  color="var(--warning)" icon={AlertTriangle} />
          </div>

          {/* Charts row */}
          <div style={{ display:'grid', gridTemplateColumns:'2fr 1fr', gap:16, marginBottom:16 }}>
            {/* Daily trend */}
            <div className="sharp-card" style={{ padding:20 }}>
              <h3 style={{ fontSize:12, fontWeight:600, margin:'0 0 16px', color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.06em' }}>
                Output Harian — Stacked per Group
              </h3>
              {byDayData.length === 0 ? (
                <div style={{ textAlign:'center', padding:40, color:'var(--muted)', fontSize:13 }}>Belum ada data</div>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={byDayData} margin={{ top:4, right:4, bottom:0, left:-10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize:11, fill:'var(--muted)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize:11, fill:'var(--muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize:11 }} />
                    {groupKeys.map((g, i) => (
                      <Bar key={g} dataKey={g} name={`Gr ${g}`} stackId="a"
                        fill={groups[g] || '#7D8590'}
                        radius={i === groupKeys.length-1 ? [3,3,0,0] : [0,0,0,0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Per-group totals */}
            <div className="sharp-card" style={{ padding:20 }}>
              <h3 style={{ fontSize:12, fontWeight:600, margin:'0 0 16px', color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.06em' }}>
                Per Group
              </h3>
              {byGroupData.length === 0 ? (
                <div style={{ textAlign:'center', padding:40, color:'var(--muted)', fontSize:13 }}>Belum ada data</div>
              ) : (
                <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                  {byGroupData.map(({ group, output, color }) => {
                    const pct = totalOutput ? Math.round(output / totalOutput * 100) : 0
                    return (
                      <div key={group}>
                        <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4, fontSize:12 }}>
                          <span style={{ fontWeight:600 }}>
                            <span style={{ display:'inline-block', width:8, height:8, borderRadius:'50%', background:color, marginRight:6 }} />
                            {group}
                          </span>
                          <span style={{ fontFamily:'monospace', color:'var(--text)' }}>{fmt(output)}</span>
                        </div>
                        <div style={{ height:6, background:'var(--card2)', borderRadius:3 }}>
                          <div style={{ height:'100%', width:`${pct}%`, background:color, borderRadius:3, transition:'width 0.4s' }} />
                        </div>
                        <div style={{ textAlign:'right', fontSize:10, color:'var(--muted)', marginTop:2 }}>{pct}%</div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Model progress vs target */}
          {modelProgress.length > 0 && (
            <div className="sharp-card" style={{ padding:20, marginBottom:16 }}>
              <h3 style={{ fontSize:12, fontWeight:600, margin:'0 0 16px', color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.06em' }}>
                Aktual vs Target per Model (Top {modelProgress.length})
              </h3>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(300px,1fr))', gap:'4px 24px' }}>
                {modelProgress.map(({ model, actual, target }) => (
                  <ProgressRow key={model} model={model} actual={actual} target={target} color="var(--amber)" />
                ))}
              </div>
            </div>
          )}

          {/* Recent reports table */}
          <div className="sharp-card">
            <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <h3 style={{ margin:0, fontSize:13, fontWeight:600 }}>Laporan Terbaru</h3>
              <span style={{ fontSize:11, color:'var(--muted)' }}>{filtered.length} laporan</span>
            </div>
            <div style={{ overflowX:'auto' }}>
              <table className="sharp-table">
                <thead>
                  <tr>
                    <th>Tanggal</th><th>Group</th><th>Shift</th><th>Line</th>
                    <th>Leader</th><th>Hari</th><th style={{ textAlign:'right' }}>Output</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(-15).reverse().map(r => (
                    <tr key={r.id}>
                      <td className="mono" style={{ fontSize:12 }}>{r.date}</td>
                      <td>
                        <span className="badge" style={{ background:(groups[r.group_name]||'#7D8590')+'22', color:groups[r.group_name]||'#7D8590' }}>
                          {r.group_name}
                        </span>
                      </td>
                      <td style={{ color:'var(--muted)', fontSize:12 }}>S{r.shift}</td>
                      <td style={{ color:'var(--muted)', fontSize:12 }}>L{r.line}</td>
                      <td style={{ fontSize:12 }}>{r.leader_name||'—'}</td>
                      <td style={{ fontSize:11, color:'var(--muted)' }}>{r.day_type}</td>
                      <td style={{ textAlign:'right' }}>
                        <span className="mono" style={{ fontWeight:700, color:'var(--success)' }}>{fmt(r.total_output)}</span>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr><td colSpan={7} style={{ textAlign:'center', padding:32, color:'var(--muted)' }}>
                      Belum ada laporan bulan ini
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
