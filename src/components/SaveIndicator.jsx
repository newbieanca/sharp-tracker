import { Cloud, CloudOff, Check, RefreshCw, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'

// status: 'idle' | 'saving' | 'saved' | 'error' | 'syncing' | 'offline'
export default function SaveIndicator({ status, lastSaved }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (status !== 'idle') {
      setVisible(true)
    } else {
      const t = setTimeout(() => setVisible(false), 3000)
      return () => clearTimeout(t)
    }
  }, [status])

  if (!visible && status === 'idle') return null

  const cfg = {
    saving:  { icon: <span className="spinner" />,        text:'Menyimpan...',     color:'var(--amber)'   },
    saved:   { icon: <Check size={13} />,                 text:'Tersimpan',        color:'var(--success)' },
    error:   { icon: <CloudOff size={13} />,              text:'Gagal — coba lagi',color:'var(--danger)'  },
    syncing: { icon: <RefreshCw size={13} style={{ animation:'spin 1s linear infinite' }} />, text:'Sync dari cloud', color:'var(--sky)' },
    offline: { icon: <WifiOff size={13} />,               text:'Offline mode',     color:'var(--muted)'   },
  }[status] || { icon: <Check size={13} />, text:'', color:'var(--muted)' }

  return (
    <div
      className="save-indicator"
      style={{
        color: cfg.color,
        borderColor: cfg.color + '44',
        opacity: visible ? 1 : 0,
        transition: 'opacity 0.3s',
      }}
    >
      {cfg.icon}
      <div>
        <div style={{ fontSize:12, fontWeight:500 }}>{cfg.text}</div>
        {lastSaved && status === 'saved' && (
          <div style={{ fontSize:10, color:'var(--muted)', marginTop:1 }}>
            {new Date(lastSaved).toLocaleTimeString('id-ID', { hour:'2-digit', minute:'2-digit', second:'2-digit' })}
          </div>
        )}
      </div>
    </div>
  )
}
