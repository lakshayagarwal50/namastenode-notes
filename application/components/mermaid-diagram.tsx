'use client'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { ChevronLeft, ChevronRight, Maximize2, Minus, Pause, Play, Plus, X } from 'lucide-react'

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
    // Resolve the next/font variable to real family names: Mermaid measures
    // label text with this string, and can't measure with var(...).
    fontFamily: `${getComputedStyle(document.body).getPropertyValue('--font-mono').trim() || 'ui-monospace'}, monospace`,
    fontSize: '16px',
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

// Split a markdown numbered list ("1. ...\n2. ...") into one string per step.
function parseSteps(markdown?: string): string[] {
  if (!markdown) return []
  return markdown
    .split(/^\s*\d+\.\s+/m)
    .map((s) => s.trim())
    .filter(Boolean)
}

const inlineMd = {
  p: ({ children }: { children?: React.ReactNode }) => <p className="mb-2 last:mb-0">{children}</p>,
  code: ({ children }: { children?: React.ReactNode }) => (
    <code className="font-mono text-[0.85em] px-1 py-px border border-border-light bg-code">{children}</code>
  ),
  strong: ({ children }: { children?: React.ReactNode }) => <strong className="font-bold">{children}</strong>,
  a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
    <a href={href} className="underline underline-offset-4 decoration-1 hover:text-accent">{children}</a>
  ),
}

interface Props {
  code: string
  title?: string
  steps?: string
}

const MIN_INLINE_SCALE = 0.8

// Left-to-right flowcharts are far wider than a phone. On narrow screens,
// lay them out top-to-bottom instead so they fit the width at a readable size.
function verticalOnNarrow(code: string, narrow: boolean): string {
  if (!narrow) return code
  return code
    .replace(/^(\s*(?:flowchart|graph))\s+(?:LR|RL)\b/m, '$1 TD')
    .replace(/^(\s*)direction\s+(?:LR|RL)\s*$/gm, '$1direction TB')
    // Sequence notes: hard <br/> stops Mermaid's word-wrap, so the text spills
    // out of the narrow note box. Let wrap do the line breaks instead.
    .replace(/^(\s*Note\s.*)$/gm, (line) => line.replace(/<br\s*\/?>/gi, ' '))
}

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const update = () => setNarrow(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return narrow
}

export function MermaidDiagram({ code, title, steps }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const id = 'mmd-' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const [svg, setSvg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [playing, setPlaying] = useState(true)
  const [open, setOpen] = useState(false)
  const narrow = useNarrow()
  const stepList = parseSteps(steps)

  useEffect(() => {
    let cancelled = false
    let renderCount = 0

    async function render() {
      const mermaid = (await import('mermaid')).default
      await document.fonts.ready // measure labels with the real font
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'base',
        themeVariables: themeVariables(),
        flowchart: { curve: 'basis', htmlLabels: true },
        sequence: {
          mirrorActors: false,
          showSequenceNumbers: true,
          // Phones: narrower participant boxes and wrapped messages, so a
          // sequence diagram is a little wider than the screen, not 3x wider.
          ...(narrow ? { width: 110, actorMargin: 24, wrap: true, messageMargin: 30, noteMargin: 6 } : {}),
        },
      })
      try {
        const { svg } = await mermaid.render(`${id}-${renderCount++}`, verticalOnNarrow(code, narrow))
        if (!cancelled) {
          setSvg(svg)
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
  }, [code, id, narrow])

  // Inline sizing: fit the column, but never shrink below MIN_INLINE_SCALE of
  // the diagram's natural size, or labels become unreadable on phones. A wide
  // diagram then scrolls sideways (and "Expand" shows it full screen).
  const [scrollable, setScrollable] = useState(false)
  useEffect(() => {
    const box = ref.current
    if (!box || !svg) return
    box.innerHTML = svg
    const el = box.querySelector('svg')
    if (!el) return
    const size = () => {
      const vb = el.viewBox.baseVal
      if (!vb || !vb.width || !vb.height) return
      const avail = box.clientWidth - 32 // p-4 padding
      const scale = Math.min(1, Math.max(avail / vb.width, MIN_INLINE_SCALE))
      el.style.width = `${vb.width * scale}px`
      el.style.height = `${vb.height * scale}px`
      el.style.maxWidth = 'none'
      el.style.flexShrink = '0'
      el.style.margin = '0 auto'
      setScrollable(vb.width * scale > avail + 1)
    }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(box)
    return () => ro.disconnect()
  }, [svg])

  if (error) {
    return (
      <pre className="mb-6 overflow-x-auto bg-code border border-border-light p-5 font-mono text-xs text-muted-foreground">
        {code}
      </pre>
    )
  }

  return (
    <>
      <figure className="relative mb-6 border border-border-light bg-code">
        <figcaption className="flex items-center justify-between gap-3 px-4 py-2 border-b border-border-light font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
          <span className="truncate">{title ?? 'Flow diagram'}</span>
          <span className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-2 py-1 border border-border-light hover:bg-foreground hover:text-background transition-colors duration-100"
              aria-label={playing ? 'Pause flow animation' : 'Play flow animation'}
            >
              {playing ? <Pause size={10} /> : <Play size={10} />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              onClick={() => setOpen(true)}
              className="inline-flex items-center gap-1.5 px-2 py-1 border border-border hover:bg-foreground hover:text-background transition-colors duration-100"
              aria-label="Open diagram full screen with explanation"
            >
              <Maximize2 size={10} />
              {stepList.length ? 'Expand + explain' : 'Expand'}
            </button>
          </span>
        </figcaption>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="block w-full cursor-zoom-in text-left"
          aria-label="Open diagram full screen"
        >
          <div
            ref={ref}
            className={`mermaid-diagram overflow-x-auto p-4 flex ${playing ? 'is-playing' : ''}`}
          />
        </button>
        {scrollable && (
          <p className="md:hidden px-4 py-1.5 border-t border-border-light font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
            Swipe sideways · tap to expand
          </p>
        )}
      </figure>

      {open && svg && (
        <DiagramViewer
          svg={svg}
          title={title ?? 'Flow diagram'}
          steps={stepList}
          playing={playing}
          setPlaying={setPlaying}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

interface ViewerProps {
  svg: string
  title: string
  steps: string[]
  playing: boolean
  setPlaying: (fn: (p: boolean) => boolean) => void
  onClose: () => void
}

// The SVG's position and size inside the scrollable box, in content pixels.
function svgBox(box: HTMLElement, el: Element) {
  const b = box.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  return {
    left: r.left - b.left + box.scrollLeft,
    top: r.top - b.top + box.scrollTop,
    width: r.width,
    height: r.height,
  }
}

function DiagramViewer({ svg, title, steps, playing, setPlaying, onClose }: ViewerProps) {
  const [active, setActive] = useState(0)
  const [zoom, setZoom] = useState(1)
  const stepRefs = useRef<(HTMLLIElement | null)[]>([])
  const closeRef = useRef<HTMLButtonElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  // Lowest zoom = whole diagram on screen (computed in size()).
  const minZoomRef = useRef(0.5)
  // While pinching: the diagram point (as a fraction of its size) that should
  // stay under the fingers, and where the fingers are inside the box.
  const anchorRef = useRef<{ fx: number; fy: number; mx: number; my: number } | null>(null)

  const clampZoom = useCallback((z: number) => Math.min(Math.max(z, minZoomRef.current), 4), [])

  // Size the SVG in pixels: fit the screen, but never below ~1.5x the
  // diagram's natural size (unless that would overflow the width), so text
  // stays readable. Tall diagrams scroll vertically instead of shrinking.
  useLayoutEffect(() => {
    const size = () => {
      const box = boxRef.current
      const el = canvasRef.current?.querySelector('svg')
      if (!box || !el) return
      const vb = el.viewBox.baseVal
      if (!vb || !vb.width || !vb.height) return
      const pad = 64
      const cw = Math.max(box.clientWidth - pad, 100)
      const ch = Math.max(box.clientHeight - pad, 100)
      const fit = Math.min(cw / vb.width, ch / vb.height)
      // At least natural size (1x) so labels stay readable on small screens;
      // pan to see the rest.
      const base = Math.max(fit, Math.min(1.5, cw / vb.width), 1)
      minZoomRef.current = Math.min(0.5, fit / base)
      const scale = base * zoom
      el.style.width = `${vb.width * scale}px`
      el.style.height = `${vb.height * scale}px`
      el.style.maxWidth = 'none'
      el.style.margin = 'auto'
      el.style.flexShrink = '0'
      // Keep the pinched point under the fingers
      const a = anchorRef.current
      if (a) {
        const g = svgBox(box, el)
        box.scrollLeft = g.left + a.fx * g.width - a.mx
        box.scrollTop = g.top + a.fy * g.height - a.my
      }
    }
    size()
    window.addEventListener('resize', size)
    return () => window.removeEventListener('resize', size)
  }, [zoom, svg])

  // Pinch to zoom (touch) and ctrl/⌘ + wheel or trackpad pinch (desktop).
  // One-finger panning is plain native scrolling of the box.
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const anchorAt = (clientX: number, clientY: number) => {
      const el = canvasRef.current?.querySelector('svg')
      if (!el) return null
      const r = box.getBoundingClientRect()
      const mx = clientX - r.left
      const my = clientY - r.top
      const g = svgBox(box, el)
      return {
        fx: (box.scrollLeft + mx - g.left) / g.width,
        fy: (box.scrollTop + my - g.top) / g.height,
        mx,
        my,
      }
    }
    let pinch: { dist: number; zoom: number } | null = null
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const mid = (t: TouchList) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2]

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return
      e.preventDefault()
      const [x, y] = mid(e.touches)
      anchorRef.current = anchorAt(x, y)
      setZoom((z) => {
        pinch = { dist: dist(e.touches), zoom: z }
        return z
      })
    }
    const onMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return
      e.preventDefault()
      const [x, y] = mid(e.touches)
      const r = box.getBoundingClientRect()
      if (anchorRef.current) {
        anchorRef.current.mx = x - r.left
        anchorRef.current.my = y - r.top
      }
      setZoom(clampZoom((pinch.zoom * dist(e.touches)) / pinch.dist))
    }
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinch = null
        anchorRef.current = null
      }
    }
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      anchorRef.current = anchorAt(e.clientX, e.clientY)
      setZoom((z) => clampZoom(z * Math.exp(-e.deltaY / 200)))
    }
    box.addEventListener('touchstart', onStart, { passive: false })
    box.addEventListener('touchmove', onMove, { passive: false })
    box.addEventListener('touchend', onEnd)
    box.addEventListener('touchcancel', onEnd)
    box.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      box.removeEventListener('touchstart', onStart)
      box.removeEventListener('touchmove', onMove)
      box.removeEventListener('touchend', onEnd)
      box.removeEventListener('touchcancel', onEnd)
      box.removeEventListener('wheel', onWheel)
    }
  }, [clampZoom])

  const go = useCallback(
    (delta: number) => setActive((a) => Math.min(Math.max(a + delta, 0), steps.length - 1)),
    [steps.length]
  )

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); go(1) }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); go(-1) }
      else if (e.key === '+' || e.key === '=') setZoom((z) => clampZoom(z + 0.25))
      else if (e.key === '-') setZoom((z) => clampZoom(z - 0.25))
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKey)
    }
  }, [go, onClose, clampZoom])

  useEffect(() => {
    stepRefs.current[active]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [active])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] flex flex-col bg-background text-foreground"
    >
      {/* Top bar */}
      <div className="flex items-center justify-between gap-4 px-5 py-3 border-b border-border-light">
        <h2 className="font-heading text-lg md:text-xl font-bold truncate">{title}</h2>
        <div className="flex items-center gap-2 shrink-0 font-mono text-[10px] tracking-widest uppercase">
          <button
            onClick={() => { anchorRef.current = null; setZoom((z) => clampZoom(z - 0.25)) }}
            className="p-1.5 border border-border-light hover:bg-foreground hover:text-background"
            aria-label="Zoom out"
          >
            <Minus size={12} />
          </button>
          <button
            onClick={() => { anchorRef.current = null; setZoom(1) }}
            className="px-2 py-1 border border-border-light hover:bg-foreground hover:text-background min-w-[52px]"
            aria-label="Fit diagram to screen"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            onClick={() => { anchorRef.current = null; setZoom((z) => clampZoom(z + 0.25)) }}
            className="p-1.5 border border-border-light hover:bg-foreground hover:text-background"
            aria-label="Zoom in"
          >
            <Plus size={12} />
          </button>
          <button
            onClick={() => setPlaying((p) => !p)}
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 border border-border-light hover:bg-foreground hover:text-background"
          >
            {playing ? <Pause size={10} /> : <Play size={10} />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            ref={closeRef}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-2 py-1 border border-border hover:bg-foreground hover:text-background"
            aria-label="Close (Esc)"
          >
            <X size={12} /> Close
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Diagram */}
        <div ref={boxRef} className="relative flex-1 min-h-[40vh] min-w-0 overflow-auto overscroll-contain bg-code touch-pan-x touch-pan-y">
          <p className="md:hidden sticky top-0 left-0 z-10 w-max px-2 py-1 bg-background/80 font-mono text-[10px] tracking-widest uppercase text-muted-foreground pointer-events-none">
            Pinch to zoom · drag to move
          </p>
          <div
            ref={canvasRef}
            className={`mermaid-diagram mermaid-viewer min-w-full min-h-full w-max flex p-8 ${playing ? 'is-playing' : ''}`}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>

        {/* Explanation */}
        {steps.length > 0 && (
          <aside className="lg:w-[420px] shrink-0 max-h-[45vh] lg:max-h-none flex flex-col border-t lg:border-t-0 lg:border-l border-border-light">
            <div className="flex items-center justify-between px-5 py-3 border-b border-border-light font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
              <span>How it works</span>
              <span>Step {active + 1} of {steps.length}</span>
            </div>
            <ol className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {steps.map((s, i) => (
                <li
                  key={i}
                  ref={(el) => { stepRefs.current[i] = el }}
                  onClick={() => setActive(i)}
                  className={`flex gap-3 px-3 py-3 cursor-pointer border-l-4 transition-colors duration-100 font-body text-[15px] leading-relaxed ${
                    i === active
                      ? 'border-accent bg-muted'
                      : 'border-transparent text-muted-foreground hover:bg-muted/60'
                  }`}
                >
                  <span
                    className={`shrink-0 w-6 h-6 flex items-center justify-center font-mono text-xs font-bold ${
                      i === active ? 'bg-accent text-white' : 'border border-border-light'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <ReactMarkdown components={inlineMd}>{s}</ReactMarkdown>
                  </div>
                </li>
              ))}
            </ol>
            <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-border-light font-mono text-[10px] tracking-widest uppercase">
              <button
                onClick={() => go(-1)}
                disabled={active === 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 border border-border-light hover:bg-foreground hover:text-background disabled:opacity-30 disabled:pointer-events-none"
              >
                <ChevronLeft size={12} /> Prev
              </button>
              <span className="text-muted-foreground hidden sm:inline">← → keys</span>
              <button
                onClick={() => go(1)}
                disabled={active === steps.length - 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 border border-border hover:bg-foreground hover:text-background disabled:opacity-30 disabled:pointer-events-none"
              >
                Next <ChevronRight size={12} />
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
