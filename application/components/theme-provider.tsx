'use client'
import { createContext, useContext, useEffect, useState } from 'react'

type Theme = 'light' | 'dark' | 'system'
export type Preset = 'classic' | 'paper' | 'dim'
export const PRESETS: { id: Preset; label: string }[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'paper', label: 'Paper' },
  { id: 'dim', label: 'Dim' },
]

interface ThemeContextValue {
  theme: Theme
  setTheme: (t: Theme) => void
  resolvedTheme: 'light' | 'dark'
  preset: Preset
  setPreset: (p: Preset) => void
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'system',
  setTheme: () => {},
  resolvedTheme: 'light',
  preset: 'classic',
  setPreset: () => {},
})

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('system')
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light')
  const [preset, setPresetState] = useState<Preset>('classic')

  useEffect(() => {
    try {
      const stored = localStorage.getItem('nn_theme') as Theme | null
      setThemeState(stored ?? 'system')
      const storedPreset = localStorage.getItem('nn_preset') as Preset | null
      if (storedPreset && PRESETS.some((p) => p.id === storedPreset)) {
        setPresetState(storedPreset)
      }
    } catch {}
  }, [])

  useEffect(() => {
    document.documentElement.dataset.preset = preset
  }, [preset])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const isDark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', isDark)
      setResolvedTheme(isDark ? 'dark' : 'light')
    }
    apply()
    if (theme === 'system') {
      mq.addEventListener('change', apply)
      return () => mq.removeEventListener('change', apply)
    }
  }, [theme])

  function setTheme(t: Theme) {
    setThemeState(t)
    try {
      localStorage.setItem('nn_theme', t)
    } catch {}
  }

  function setPreset(p: Preset) {
    setPresetState(p)
    try {
      localStorage.setItem('nn_preset', p)
    } catch {}
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme, preset, setPreset }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
