import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, ClipboardList, History,
  CalendarDays, Settings, Sun, Moon,
} from 'lucide-react'
import { useSettings } from '../lib/settingsContext'

const TABS = [
  { to: '/dashboard', label: 'Dashboard',    icon: LayoutDashboard },
  { to: '/input',     label: 'Input Harian', icon: ClipboardList   },
  { to: '/history',   label: 'Histori',      icon: History         },
  { to: '/schedule',  label: 'Jadwal',       icon: CalendarDays    },
  { to: '/settings',  label: 'Setting',      icon: Settings        },
]

// Sharp logo
function SharpLogo() {
  return (
    <div style={{ display:"flex", alignItems:"baseline", gap:8, userSelect:"none" }}>
      <span style={{
        fontFamily:"Inter,sans-serif", fontWeight:900, fontSize:22,
        color:"#ED1C24", letterSpacing:"-0.04em",
      }}>SHARP</span>
      <span style={{
        fontFamily:"Inter,sans-serif", fontWeight:400, fontSize:12,
        color:"var(--muted)", letterSpacing:"0.02em", whiteSpace:"nowrap",
      }}>Production Tracker</span>
    </div>
  )
}

export default function Navbar({ activeGroup, onGroupChange }) {
  const { settings, saveSettings } = useSettings()
  const groups = settings.groups || {}
  const theme  = settings.theme || 'dark'

  const toggleTheme = () => saveSettings({ theme: theme === 'dark' ? 'light' : 'dark' })

  return (
    <>
      {/* ── Desktop top nav ── */}
      <header className="top-nav" style={{
        background:   'var(--card)',
        borderBottom: '1px solid var(--border)',
        position:     'sticky', top: 0, zIndex: 40,
      }}>
        <div style={{ maxWidth: 1440, margin: '0 auto', padding: '0 16px' }}>
          {/* Row 1: logo + group selector + theme */}
          <div style={{ display:'flex', alignItems:'center', gap:16, paddingTop:10, paddingBottom:8 }}>
            <SharpLogo />
            <div style={{ flex:1 }} />

            {/* Group selector */}
            <div style={{ display:'flex', alignItems:'center', gap:6 }}>
              <span style={{ fontSize:11, color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.06em' }}>Group</span>
              {Object.entries(groups).map(([g, color]) => (
                <button
                  key={g}
                  onClick={() => onGroupChange(g)}
                  style={{
                    width: 32, height: 32,
                    borderRadius: '50%',
                    background: activeGroup === g ? color : 'transparent',
                    border: `2px solid ${color}`,
                    color: activeGroup === g ? '#0D1117' : color,
                    fontWeight: 700, fontSize: 13,
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}
                  title={`Group ${g}`}
                >{g}</button>
              ))}
            </div>

            {/* Theme toggle */}
            <button onClick={toggleTheme} className="btn btn-ghost" style={{ padding:'6px 10px' }}>
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>

          {/* Row 2: navigation tabs */}
          <nav style={{ display:'flex', gap:4, paddingBottom:4 }}>
            {TABS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `nav-tab${isActive ? ' active' : ''}`}
              >
                <Icon size={14} />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      {/* ── Mobile bottom nav ── */}
      <nav className="bottom-nav">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}
          >
            <Icon size={20} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  )
}
