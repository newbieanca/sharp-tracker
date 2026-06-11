import { useState, useEffect } from 'react'
import {
  Save, Plus, Trash2, Sun, Moon, RotateCcw,
  ChevronDown, ChevronUp, GripVertical, AlertCircle,
} from 'lucide-react'
import { useSettings } from '../lib/settingsContext'
import { DEFAULT_LEADERS, GROUP_COLORS, MODEL_CATALOG, JAM_MASTER } from '../lib/masterData'
import { toast } from 'sonner'

// ── Collapsible section
function Section({ id, title, badge, children, onSave, saving, saved, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="sharp-card" style={{ marginBottom: 14 }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%', background: 'none', border: 'none', cursor: 'pointer',
          padding: '13px 16px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          borderBottom: open ? '1px solid var(--border)' : 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>{title}</span>
          {badge !== undefined && (
            <span style={{
              fontSize: 11, padding: '1px 8px', borderRadius: 99,
              background: 'var(--card2)', color: 'var(--muted)',
              border: '1px solid var(--border)',
            }}>{badge}</span>
          )}
          {saved && (
            <span style={{ fontSize: 11, color: 'var(--success)', fontWeight: 600 }}>✓ Tersimpan</span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {onSave && open && (
            <button
              className="btn btn-primary"
              onClick={e => { e.stopPropagation(); onSave() }}
              disabled={saving}
              style={{ fontSize: 12, padding: '4px 12px' }}
            >
              <Save size={12} />
              {saving ? 'Menyimpan...' : 'Simpan ke Cloud'}
            </button>
          )}
          {open ? <ChevronUp size={16} color="var(--muted)" /> : <ChevronDown size={16} color="var(--muted)" />}
        </div>
      </button>
      {open && <div style={{ padding: 16 }}>{children}</div>}
    </div>
  )
}

// ── Tag pill for leaders list
function LeaderTag({ value, onChange, onRemove }) {
  const [editing, setEditing] = useState(false)
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      background: 'var(--card2)', border: '1px solid var(--border)',
      borderRadius: 6, padding: '4px 6px 4px 10px',
      maxWidth: 200,
    }}>
      {editing ? (
        <input
          autoFocus
          style={{ background: 'transparent', border: 'none', color: 'var(--text)', fontSize: 12, width: 120, outline: 'none' }}
          value={value}
          onChange={e => onChange(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={e => e.key === 'Enter' && setEditing(false)}
        />
      ) : (
        <span
          style={{ fontSize: 12, cursor: 'text', userSelect: 'none' }}
          onClick={() => setEditing(true)}
        >{value || <span style={{ color: 'var(--muted)' }}>klik untuk edit</span>}</span>
      )}
      <button onClick={onRemove} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', padding: '1px 3px', lineHeight: 1 }}>
        <Trash2 size={10} />
      </button>
    </div>
  )
}

export default function SettingsPage() {
  const { settings, saveSettings } = useSettings()

  // ── Local state for each section
  const [leaders,   setLeaders]  = useState([...(settings.leaders || DEFAULT_LEADERS)])
  const [groups,    setGroups]   = useState({ ...(settings.groups  || GROUP_COLORS) })
  const [theme,     setTheme]    = useState(settings.theme || 'dark')
  const [jamLocal,  setJamLocal] = useState(
    JSON.parse(JSON.stringify(settings.jamMaster || JAM_MASTER))
  )
  const [modelsLocal, setModelsLocal] = useState([...(settings.models || MODEL_CATALOG)])

  // ── Save states
  const [sav, setSav] = useState({})
  const [svd, setSvd] = useState({})

  const doSave = async (key, data) => {
    setSav(s => ({ ...s, [key]: true }))
    await saveSettings(data)
    setSav(s => ({ ...s, [key]: false }))
    setSvd(s => ({ ...s, [key]: true }))
    toast.success(`${key} disimpan ke cloud`)
    setTimeout(() => setSvd(s => ({ ...s, [key]: false })), 3000)
  }

  // Sync from settings if changed externally
  useEffect(() => {
    setLeaders([...(settings.leaders || DEFAULT_LEADERS)])
    setGroups({ ...(settings.groups || GROUP_COLORS) })
    setTheme(settings.theme || 'dark')
  }, [settings.leaders, settings.groups, settings.theme])

  // ── Leaders helpers
  const addLeader   = () => setLeaders(l => [...l, ''])
  const removeLeader= (i) => setLeaders(l => l.filter((_, xi) => xi !== i))
  const changeLeader= (i, v) => setLeaders(l => l.map((x, xi) => xi === i ? v : x))

  // ── Jam slot helpers
  const updateJamSlot = (code, slotIdx, value) => {
    setJamLocal(prev => {
      const next = { ...prev }
      next[code] = { ...next[code], slots: [...next[code].slots] }
      next[code].slots[slotIdx] = value
      return next
    })
  }
  const updateJamLabel = (code, value) => {
    setJamLocal(prev => ({ ...prev, [code]: { ...prev[code], label: value } }))
  }

  // ── Model helpers
  const updateModel = (i, field, value) =>
    setModelsLocal(ms => ms.map((m, mi) => mi !== i ? m : { ...m, [field]: value }))
  const addModel    = () => setModelsLocal(ms => [...ms, { name: '', code: '' }])
  const removeModel = (i) => setModelsLocal(ms => ms.filter((_, mi) => mi !== i))

  // ── Model search
  const [modelSearch, setModelSearch] = useState('')
  const filteredModels = modelsLocal.filter(m =>
    !modelSearch ||
    m.name?.toLowerCase().includes(modelSearch.toLowerCase()) ||
    m.code?.includes(modelSearch)
  )

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '20px 16px' }}>
      <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Setting</h1>
      <p style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 20 }}>
        Semua perubahan akan di-broadcast realtime ke semua user yang sedang online.
      </p>

      {/* ── TEMA ── */}
      <Section id="theme" title="Tema" defaultOpen={true} onSave={() => doSave('Tema', { theme })} saving={sav.Tema} saved={svd.Tema}>
        <div style={{ display: 'flex', gap: 12 }}>
          {['dark', 'light'].map(t => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '10px 24px', borderRadius: 8, cursor: 'pointer',
                background: theme === t ? 'var(--amber)' : 'var(--card2)',
                color:      theme === t ? '#0D1117'    : 'var(--muted)',
                border:    `1px solid ${theme === t ? 'var(--amber)' : 'var(--border)'}`,
                fontWeight: theme === t ? 700 : 400,
                fontSize: 13, transition: 'all 0.15s',
              }}
            >
              {t === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
              {t === 'dark' ? 'Dark Mode' : 'Light Mode'}
            </button>
          ))}
        </div>
        <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 10 }}>
          Preferensi tema disimpan per-device di localStorage. Klik "Simpan ke Cloud" untuk sync ke semua user.
        </p>
      </Section>

      {/* ── LEADERS ── */}
      <Section
        id="leaders" title="Leaders" badge={leaders.length}
        onSave={() => doSave('Leaders', { leaders: leaders.filter(l => l.trim()) })}
        saving={sav.Leaders} saved={svd.Leaders}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          {leaders.map((l, i) => (
            <LeaderTag key={i} value={l} onChange={v => changeLeader(i, v)} onRemove={() => removeLeader(i)} />
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={addLeader}>
            <Plus size={12} /> Tambah Leader
          </button>
          <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => setLeaders([...DEFAULT_LEADERS])}>
            <RotateCcw size={12} /> Reset Default
          </button>
        </div>
      </Section>

      {/* ── GROUP COLORS ── */}
      <Section
        id="groups" title="Warna Group" badge="A–F"
        onSave={() => doSave('Warna Group', { groups })}
        saving={sav['Warna Group']} saved={svd['Warna Group']}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: 12 }}>
          {Object.entries(groups).map(([g, color]) => (
            <div key={g} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              background: 'var(--card2)', borderRadius: 8, padding: '10px 14px',
              border: `1px solid ${color}33`,
            }}>
              <div style={{
                width: 40, height: 40, borderRadius: '50%', background: color,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 900, color: '#0D1117', fontSize: 16, flexShrink: 0,
              }}>{g}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Group {g}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="color" value={color}
                    onChange={e => setGroups(gs => ({ ...gs, [g]: e.target.value }))}
                    style={{ width: 28, height: 28, border: 'none', background: 'none', padding: 0, cursor: 'pointer', borderRadius: 4 }}
                  />
                  <input
                    className="sharp-input"
                    style={{ fontFamily: 'monospace', fontSize: 12, flex: 1 }}
                    value={color}
                    onChange={e => setGroups(gs => ({ ...gs, [g]: e.target.value }))}
                    placeholder="#F59E0B"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
        <button className="btn btn-ghost" style={{ fontSize: 12, marginTop: 12 }} onClick={() => setGroups({ ...GROUP_COLORS })}>
          <RotateCcw size={12} /> Reset Default
        </button>
      </Section>

      {/* ── JAM MASTER ── */}
      <Section
        id="jam" title="Jam Master" badge="15 kode"
        onSave={() => doSave('Jam Master', { jamMaster: jamLocal })}
        saving={sav['Jam Master']} saved={svd['Jam Master']}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 14, padding: '8px 12px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 6 }}>
          <AlertCircle size={13} color="var(--amber)" />
          <span style={{ fontSize: 11, color: 'var(--amber)' }}>
            Edit slot waktu sebagai teks "HH:MM-HH:MM". Klik cell untuk edit.
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {Object.entries(jamLocal).map(([code, jam]) => (
            <div key={code} className="sharp-card-2" style={{ padding: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                <span className="mono" style={{ fontWeight: 800, color: 'var(--amber)', fontSize: 14, minWidth: 30 }}>
                  {code}
                </span>
                <input
                  className="sharp-input"
                  style={{ flex: 1, minWidth: 160, fontSize: 12 }}
                  value={jam.label}
                  onChange={e => updateJamLabel(code, e.target.value)}
                  placeholder="Label kode jam"
                />
                <div style={{ display: 'flex', gap: 6 }}>
                  {[
                    { k: 'shift',   v: `S${jam.shift}`  },
                    { k: 'line',    v: `L${jam.line}`   },
                    { k: 'dayType', v: jam.dayType       },
                  ].map(({ k, v }) => (
                    <span key={k} style={{
                      fontSize: 10, padding: '2px 8px', borderRadius: 99,
                      background: 'var(--card)', border: '1px solid var(--border)',
                      color: 'var(--muted)',
                    }}>{v}</span>
                  ))}
                </div>
              </div>
              {/* Slot time inputs */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {jam.slots.map((slot, si) => (
                  <div key={si} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ fontSize: 10, color: 'var(--muted)', minWidth: 16, textAlign: 'right' }}>{si + 1}</span>
                    <input
                      style={{
                        background: 'var(--bg)', border: '1px solid var(--border)',
                        borderRadius: 4, color: 'var(--text)',
                        fontFamily: 'monospace', fontSize: 11,
                        padding: '3px 6px', width: 108,
                        textAlign: 'center',
                      }}
                      value={slot}
                      onChange={e => updateJamSlot(code, si, e.target.value)}
                      placeholder="HH:MM-HH:MM"
                    />
                  </div>
                ))}
                {/* Add slot button */}
                <button
                  onClick={() => setJamLocal(prev => ({
                    ...prev,
                    [code]: { ...prev[code], slots: [...prev[code].slots, ''] }
                  }))}
                  style={{ background: 'none', border: '1px dashed var(--border)', borderRadius: 4, color: 'var(--muted)', cursor: 'pointer', padding: '3px 8px', fontSize: 11 }}
                >
                  + slot
                </button>
                {/* Remove last slot */}
                {jam.slots.length > 1 && (
                  <button
                    onClick={() => setJamLocal(prev => ({
                      ...prev,
                      [code]: { ...prev[code], slots: prev[code].slots.slice(0, -1) }
                    }))}
                    style={{ background: 'none', border: '1px dashed rgba(251,113,133,0.4)', borderRadius: 4, color: 'var(--danger)', cursor: 'pointer', padding: '3px 8px', fontSize: 11 }}
                  >
                    − slot
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <button className="btn btn-ghost" style={{ fontSize: 12, marginTop: 12 }} onClick={() => setJamLocal(JSON.parse(JSON.stringify(JAM_MASTER)))}>
          <RotateCcw size={12} /> Reset Default
        </button>
      </Section>

      {/* ── MODEL CATALOG ── */}
      <Section
        id="models" title="Model Catalog" badge={`${modelsLocal.length} model`}
        onSave={() => doSave('Model Catalog', { models: modelsLocal.filter(m => m.name.trim()) })}
        saving={sav['Model Catalog']} saved={svd['Model Catalog']}
      >
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          <input
            className="sharp-input"
            style={{ flex: 1, minWidth: 200 }}
            placeholder="Cari nama model atau kode..."
            value={modelSearch}
            onChange={e => setModelSearch(e.target.value)}
          />
          <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={addModel}>
            <Plus size={12} /> Tambah Model
          </button>
          <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => { setModelsLocal([...MODEL_CATALOG]); setModelSearch('') }}>
            <RotateCcw size={12} /> Reset Default (122)
          </button>
        </div>

        {modelSearch && (
          <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>
            Menampilkan {filteredModels.length} dari {modelsLocal.length} model
          </div>
        )}

        <div style={{ maxHeight: '50vh', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 6 }}>
          <table className="sharp-table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>#</th>
                <th>Nama Model</th>
                <th style={{ width: 100 }}>Kode (5 digit)</th>
                <th style={{ width: 40 }}></th>
              </tr>
            </thead>
            <tbody>
              {filteredModels.map((m, displayIdx) => {
                const realIdx = modelsLocal.indexOf(m)
                return (
                  <tr key={realIdx}>
                    <td style={{ color: 'var(--muted)', fontSize: 11 }}>{realIdx + 1}</td>
                    <td>
                      <input
                        style={{ background: 'transparent', border: 'none', color: 'var(--text)', fontSize: 12, width: '100%', padding: '2px 4px' }}
                        value={m.name}
                        onChange={e => updateModel(realIdx, 'name', e.target.value)}
                        placeholder="ES-XXXXX-XX"
                      />
                    </td>
                    <td>
                      <input
                        style={{ background: 'transparent', border: 'none', color: 'var(--muted)', fontFamily: 'monospace', fontSize: 12, width: '100%', textAlign: 'center', padding: '2px 4px' }}
                        value={m.code}
                        onChange={e => updateModel(realIdx, 'code', e.target.value)}
                        placeholder="94000"
                        maxLength={5}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button onClick={() => removeModel(realIdx)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', padding: 4 }}>
                        <Trash2 size={11} />
                      </button>
                    </td>
                  </tr>
                )
              })}
              {filteredModels.length === 0 && (
                <tr><td colSpan={4} style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>
                  {modelSearch ? 'Tidak ditemukan' : 'Belum ada model'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {/* ── INFO VERSI ── */}
      <div style={{ marginTop: 24, padding: '12px 16px', background: 'var(--card2)', borderRadius: 8, border: '1px solid var(--border)', fontSize: 12, color: 'var(--muted)' }}>
        <strong style={{ color: 'var(--text)' }}>SHARP Production Tracker</strong>
        {' '}v3.0.0 · PT Sharp Electronics Indonesia — WM Division · Karawang Factory
        <br />
        Stack: React 18 · Supabase · Recharts · Tailwind CSS · Vite
      </div>
    </div>
  )
}
