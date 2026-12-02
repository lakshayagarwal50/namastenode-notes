'use client'
import { useEffect, useRef, useState } from 'react'
import { Palette, Check } from 'lucide-react'
import { PRESETS, useTheme, type Preset } from './theme-provider'

// Swatch colors: [background, foreground] for light and dark, matching globals.css
const SWATCHES: Record<Preset, { light: [string, string]; dark: [string, string] }> = {
  classic: { light: ['#FCFCFB', '#171717'], dark: ['#121212', '#E5E5E5'] },
  paper: { light: ['#F5EFE3', '#3A332B'], dark: ['#1E1B17', '#DCD3C4'] },
  dim: { light: ['#EEF0F3', '#2E3440'], dark: ['#1E222A', '#C8CED8'] },
}

export function PresetPicker() {
  const { preset, setPreset, resolvedTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Color preset"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Color preset"
        className="inline-flex items-center justify-center px-3 py-1.5 border border-border hover:bg-foreground hover:text-background transition-colors duration-100"
      >
        <Palette size={13} strokeWidth={1.5} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-40 bg-background border border-border z-50"
        >
          {PRESETS.map((p) => {
            const [bg, fg] = SWATCHES[p.id][resolvedTheme]
            const active = p.id === preset
            return (
              <button
                key={p.id}
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setPreset(p.id)
                  setOpen(false)
                }}
                className="w-full flex items-center gap-3 px-3 py-2 font-mono text-xs tracking-wide text-left hover:bg-muted"
              >
                <span
                  className="w-4 h-4 border border-border-light flex items-center justify-center text-[9px] font-bold"
                  style={{ background: bg, color: fg }}
                  aria-hidden="true"
                >
                  A
                </span>
                <span className="flex-1">{p.label}</span>
                {active && <Check size={12} strokeWidth={2} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
