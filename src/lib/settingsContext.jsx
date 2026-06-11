import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'
import { DEFAULT_LEADERS, GROUP_COLORS, MODEL_CATALOG, JAM_MASTER } from './masterData'

const SettingsCtx = createContext(null)

const DEFAULT_SETTINGS = {
  leaders:    DEFAULT_LEADERS,
  groups:     GROUP_COLORS,
  models:     MODEL_CATALOG,
  jamMaster:  JAM_MASTER,
  theme:      'dark',
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    // Try localStorage cache
    try {
      const cached = localStorage.getItem('sharp_settings')
      if (cached) return { ...DEFAULT_SETTINGS, ...JSON.parse(cached) }
    } catch {}
    return DEFAULT_SETTINGS
  })
  const [loading, setLoading] = useState(true)

  // Apply theme to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'dark')
    localStorage.setItem('sharp_theme', settings.theme || 'dark')
  }, [settings.theme])

  // Load from Supabase
  useEffect(() => {
    const load = async () => {
      try {
        const { data, error } = await supabase
          .from('app_settings')
          .select('data')
          .eq('id', 'global')
          .single()
        if (!error && data?.data) {
          const merged = { ...DEFAULT_SETTINGS, ...data.data }
          setSettings(merged)
          localStorage.setItem('sharp_settings', JSON.stringify(merged))
        }
      } catch {}
      setLoading(false)
    }
    load()

    // Realtime subscribe
    const channel = supabase
      .channel('app_settings_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, (payload) => {
        if (payload.new?.data) {
          const merged = { ...DEFAULT_SETTINGS, ...payload.new.data }
          setSettings(merged)
          localStorage.setItem('sharp_settings', JSON.stringify(merged))
        }
      })
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [])

  const saveSettings = useCallback(async (patch) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    localStorage.setItem('sharp_settings', JSON.stringify(next))
    try {
      await supabase.from('app_settings').upsert({ id: 'global', data: next })
    } catch (e) {
      console.error('Settings save error', e)
    }
  }, [settings])

  return (
    <SettingsCtx.Provider value={{ settings, loading, saveSettings }}>
      {children}
    </SettingsCtx.Provider>
  )
}

export function useSettings() {
  const ctx = useContext(SettingsCtx)
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider')
  return ctx
}
