import { useState, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import { SettingsProvider } from './lib/settingsContext'
import Navbar      from './components/Navbar'
import DashboardPage from './routes/dashboard'
import InputPage     from './routes/input'
import HistoryPage   from './routes/history'
import SchedulePage  from './routes/schedule'
import SettingsPage  from './routes/settings'

// PWA update notification
function usePWAUpdate() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        toast('Versi baru tersedia!', {
          description: 'Refresh halaman untuk mendapatkan update terbaru.',
          action: { label: 'Refresh', onClick: () => window.location.reload() },
          duration: Infinity,
        })
      })
    }
  }, [])
}

// PWA install prompt
function useInstallPrompt() {
  const [prompt, setPrompt] = useState(null)

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault()
      setPrompt(e)
      // Show install toast after 10s
      setTimeout(() => {
        toast('Install Aplikasi', {
          description: 'Tambahkan SHARP Production Tracker ke layar utama perangkat Anda.',
          action: {
            label: 'Install',
            onClick: () => {
              e.prompt()
              e.userChoice.then(() => setPrompt(null))
            }
          },
          duration: 12000,
        })
      }, 10000)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  return prompt
}

export default function App() {
  const [activeGroup, setActiveGroup] = useState('A')
  usePWAUpdate()
  useInstallPrompt()

  return (
    <SettingsProvider>
      <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)' }}>
        <Navbar activeGroup={activeGroup} onGroupChange={setActiveGroup} />

        <main className="main-content">
          <Routes>
            <Route path="/"          element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage activeGroup={activeGroup} />} />
            <Route path="/input"     element={<InputPage     activeGroup={activeGroup} />} />
            <Route path="/history"   element={<HistoryPage />} />
            <Route path="/schedule"  element={<SchedulePage />} />
            <Route path="/settings"  element={<SettingsPage />} />
          </Routes>
        </main>

        <Toaster
          position="bottom-right"
          theme="dark"
          richColors
          closeButton
          toastOptions={{
            style: {
              background: 'var(--card)',
              border:     '1px solid var(--border)',
              color:      'var(--text)',
              fontSize:   '13px',
            },
          }}
        />
      </div>
    </SettingsProvider>
  )
}
