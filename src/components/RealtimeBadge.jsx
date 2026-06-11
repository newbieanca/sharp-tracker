import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function RealtimeBadge() {
  const [status, setStatus] = useState('connecting') // connecting | connected | disconnected

  useEffect(() => {
    const channel = supabase.channel('ping_channel')
      .subscribe((state) => {
        if      (state === 'SUBSCRIBED')   setStatus('connected')
        else if (state === 'CLOSED')       setStatus('disconnected')
        else if (state === 'CHANNEL_ERROR')setStatus('disconnected')
        else                               setStatus('connecting')
      })
    return () => supabase.removeChannel(channel)
  }, [])

  const cfg = {
    connecting:   { color:'var(--muted)',   label:'Menghubungkan' },
    connected:    { color:'var(--success)', label:'Realtime Aktif' },
    disconnected: { color:'var(--danger)',  label:'Offline'        },
  }[status]

  return (
    <div style={{ display:'flex', alignItems:'center', gap:5, fontSize:11, color:cfg.color }}>
      <span
        className="pulse-dot"
        style={{ background: cfg.color, animationPlayState: status === 'connected' ? 'running' : 'paused' }}
      />
      {cfg.label}
    </div>
  )
}
