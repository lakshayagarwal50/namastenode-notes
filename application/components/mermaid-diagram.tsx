'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'

// Reads a theme token ("R G B" channels from globals.css) as a hex color,
// because Mermaid derives shades from hex/rgb strings, not CSS variables.
function token(name: string): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const [r, g, b] = raw.split(/\s+/).map(Number)
  if ([r, g, b].some((n) => Number.isNaN(n))) return '#888888'
  return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')
}

function themeVariables() {
  const bg = token('--c-background')
  const fg = token('--c-foreground')
  const muted = token('--c-muted')
  const mutedFg = token('--c-muted-foreground')
  const line = token('--c-border-light')
  const code = token('--c-code')
  return {
    darkMode: document.documentElement.classList.contains('dark'),
    background: bg,
    fontFamily: 'var(--font-mono), ui-monospace, monospace',
    fontSize: '14px',
    primaryColor: muted,
    primaryTextColor: fg,
    primaryBorderColor: mutedFg,
    secondaryColor: code,
    secondaryTextColor: fg,
    secondaryBorderColor: mutedFg,
    tertiaryColor: bg,
    tertiaryTextColor: fg,
    tertiaryBorderColor: line,
    lineColor: '#3C873A',
    textColor: fg,
    mainBkg: muted,
    nodeBorder: mutedFg,
    clusterBkg: code,
    clusterBorder: line,
    edgeLabelBackground: bg,
    actorBkg: muted,
    actorBorder: mutedFg,
    actorTextColor: fg,
    actorLineColor: line,
    signalColor: fg,
    signalTextColor: fg,
    labelBoxBkgColor: muted,
    labelBoxBorderColor: mutedFg,
    labelTextColor: fg,
    loopTextColor: fg,
    noteBkgColor: code,
    noteTextColor: fg,
    noteBorderColor: line,
    activationBkgColor: code,
    activationBorderColor: mutedFg,
    sequenceNumberColor: bg,
  }
}

export function MermaidDiagram({ code }: { code: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const id = 'mmd-' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const [error, setError] = useState<string | null>(null)
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    let cancelled = false
    let renderCount = 0

    async function render() {
      const mermaid = (await import('mermaid')).default
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'base',
        themeVariables: themeVariables(),
        flowchart: { curve: 'basis', htmlLabels: true },
        sequence: { mirrorActors: false, showSequenceNumbers: true },
      })
      try {
        const { svg } = await mermaid.render(`${id}-${renderCount++}`, code)
        if (!cancelled && ref.current) {
          ref.current.innerHTML = svg
          setError(null)
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e))
      }
    }

    render()

    // Re-render when light/dark mode or the color preset changes
    const observer = new MutationObserver(() => render())
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-preset'],
    })
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [code, id])

  if (error) {
    return (
      <pre className="mb-6 overflow-x-auto bg-code border border-border-light p-5 font-mono text-xs text-muted-foreground">
        {code}
      </pre>
    )
  }

  return (
    <figure className="relative mb-6 border border-border-light bg-code">
      <figcaption className="flex items-center justify-between px-4 py-2 border-b border-border-light font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
        <span>Flow diagram</span>
        <button
          onClick={() => setPlaying((p) => !p)}
          className="inline-flex items-center gap-1.5 px-2 py-1 border border-border-light hover:bg-foreground hover:text-background transition-colors duration-100"
          aria-label={playing ? 'Pause flow animation' : 'Play flow animation'}
        >
          {playing ? <Pause size={10} /> : <Play size={10} />}
          {playing ? 'Pause' : 'Play'}
        </button>
      </figcaption>
      <div
        ref={ref}
        className={`mermaid-diagram overflow-x-auto p-4 flex justify-center ${playing ? 'is-playing' : ''}`}
      />
    </figure>
  )
}
