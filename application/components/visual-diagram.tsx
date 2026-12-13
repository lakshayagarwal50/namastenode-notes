'use client'
// Hand-laid-out diagrams for the notes: short labels in boxes, icons, colour per layer,
// and the explanations moved OUT of the boxes into a detail panel (click a box, or
// "Step through"). Written in a chapter as a ```diagram fence holding JSON; see
// highlightCodeBlocks() in markdown-renderer.tsx.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  AlarmClock, ArrowDown, ArrowUp, Braces, Cable, ChevronLeft, ChevronRight, Clock, Cpu,
  DoorClosed, FileArchive, FileCode2, FolderOpen, Globe, Hexagon, Hourglass, Inbox, Layers,
  ListChecks, ListOrdered, Lock, MemoryStick, MousePointerClick, Network, Package, Play, Plug,
  Radar, RefreshCw, Repeat, Server, Settings2, Trash2, Users, X, Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  'alarm-clock': AlarmClock, braces: Braces, cable: Cable, clock: Clock, cpu: Cpu,
  'door-closed': DoorClosed, 'file-archive': FileArchive, 'file-code': FileCode2,
  folder: FolderOpen, globe: Globe, hexagon: Hexagon, hourglass: Hourglass, inbox: Inbox,
  layers: Layers, 'list-checks': ListChecks, 'list-ordered': ListOrdered, lock: Lock,
  memory: MemoryStick, network: Network, package: Package, plug: Plug, radar: Radar,
  refresh: RefreshCw, repeat: Repeat, server: Server, settings: Settings2, trash: Trash2,
  users: Users, zap: Zap,
}

// Translucent tints work on every colour preset, light and dark (like the callouts).
const COLORS: Record<string, string> = {
  blue: '#3B82F6', green: '#22A04A', amber: '#E0A100', cyan: '#0EA5B7',
  purple: '#8B5CF6', slate: '#7C8A9E', rose: '#E5484D',
}

interface Link { label: string; href: string }
interface Item { label: string; icon: string; detail?: string }
interface Layer {
  name: string; tag?: string; icon: string; color: string
  items: Item[]; side?: { label: string; items: Item[] }
  down?: string; detail: string; link?: Link
}
interface LayersSpec { type: 'layers'; title: string; up?: { label: string; detail: string }; layers: Layer[] }

interface Phase { name: string; sub?: string; icon: string; detail: string }
interface CycleSpec {
  type: 'cycle'; title: string; color?: string
  phases: Phase[]
  center: { name: string; sub?: string; icon: string; detail: string; color?: string }
  footer?: string; link?: Link
}

export type VisualSpec = LayersSpec | CycleSpec

// One "thing" the detail panel can show.
interface Focus { icon: string; color: string; title: string; detail: string; link?: Link; step?: number }

// Tiny inline formatter: `code` and **bold** only.
function Rich({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('`') ? (
          <code key={i} className="font-mono text-[0.85em] px-1 py-0.5 bg-foreground/[0.06] border border-border-light">{p.slice(1, -1)}</code>
        ) : p.startsWith('**') ? (
          <strong key={i}>{p.slice(2, -2)}</strong>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  )
}

function Icon({ name, size = 16, color }: { name: string; size?: number; color?: string }) {
  const C = ICONS[name] ?? Package
  return <C size={size} strokeWidth={1.75} style={color ? { color } : undefined} aria-hidden />
}

// ---------------------------------------------------------------------------
// Shared frame: title bar, step controls, detail panel
// ---------------------------------------------------------------------------
function Frame({
  title, steps, focus, step, setStep, onClear, children,
}: {
  title: string; steps: number; focus: Focus | null; step: number | null
  setStep: (n: number | null) => void; onClear: () => void; children: ReactNode
}) {
  // ← / → move through the steps while step mode is on
  useEffect(() => {
    if (step === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setStep(Math.min(steps - 1, step + 1))
      if (e.key === 'ArrowLeft') setStep(Math.max(0, step - 1))
      if (e.key === 'Escape') setStep(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step, steps, setStep])

  const btn = 'inline-flex items-center gap-1.5 px-2.5 py-1 border border-border-light text-xs font-mono hover:bg-foreground/[0.06] disabled:opacity-30 disabled:hover:bg-transparent transition-colors'
  return (
    <figure className="not-prose my-8 border border-border dark:border-border-light bg-code">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-border-light">
        <figcaption className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{title}</figcaption>
        {step === null ? (
          <button className={btn} onClick={() => setStep(0)}>
            <Play size={12} /> Step through
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <button className={btn} onClick={() => setStep(step - 1)} disabled={step === 0} aria-label="Previous step"><ChevronLeft size={13} /></button>
            <span className="font-mono text-xs tabular-nums w-12 text-center">{step + 1} / {steps}</span>
            <button className={btn} onClick={() => setStep(step + 1)} disabled={step === steps - 1} aria-label="Next step"><ChevronRight size={13} /></button>
            <button className={btn} onClick={() => setStep(null)} aria-label="Stop stepping"><X size={13} /></button>
          </div>
        )}
      </div>

      <div className="p-4 md:p-6">{children}</div>

      {/* Detail panel: the explanation lives here, not inside the boxes */}
      <div className="border-t border-border-light px-4 md:px-6 py-4 min-h-[5.5rem]" aria-live="polite">
        {focus ? (
          <div className="flex gap-3">
            <div className="shrink-0 w-9 h-9 flex items-center justify-center border" style={{ borderColor: focus.color, background: focus.color + '1f' }}>
              <Icon name={focus.icon} size={18} color={focus.color} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <p className="font-mono text-sm font-semibold mb-1">{focus.title}</p>
                {step === null && (
                  <button onClick={onClear} className="text-muted-foreground hover:text-foreground" aria-label="Close details"><X size={14} /></button>
                )}
              </div>
              <p className="font-body text-[15px] leading-relaxed m-0"><Rich text={focus.detail} /></p>
              {focus.link && (
                <a href={focus.link.href} className="inline-block mt-2 font-mono text-xs underline underline-offset-4 decoration-accent hover:text-accent">
                  {focus.link.label} →
                </a>
              )}
            </div>
          </div>
        ) : (
          <p className="flex items-center gap-2 font-mono text-xs text-muted-foreground m-0">
            <MousePointerClick size={14} /> Click any box to see what it does, or press “Step through”.
          </p>
        )}
      </div>
    </figure>
  )
}

// ---------------------------------------------------------------------------
// Layer stack: architecture diagrams (who calls whom, top to bottom)
// ---------------------------------------------------------------------------
function LayersDiagram({ spec }: { spec: LayersSpec }) {
  const [picked, setPicked] = useState<Focus | null>(null)
  const [step, setStep] = useState<number | null>(null)
  const steps = spec.layers.length + (spec.up ? 1 : 0)

  const layerFocus = useCallback((i: number): Focus => {
    const l = spec.layers[i]
    return { icon: l.icon, color: COLORS[l.color] ?? COLORS.slate, title: l.name, detail: l.detail, link: l.link, step: i }
  }, [spec.layers])
  const upFocus: Focus | null = spec.up
    ? { icon: 'refresh', color: COLORS.green, title: spec.up.label, detail: spec.up.detail, step: spec.layers.length }
    : null

  const focus = step !== null ? (step < spec.layers.length ? layerFocus(step) : upFocus) : picked
  const activeLayer = step !== null ? step : null
  const upActive = step === spec.layers.length

  return (
    <Frame title={spec.title} steps={steps} focus={focus} step={step} setStep={setStep} onClear={() => setPicked(null)}>
      <div className="flex gap-3 md:gap-4">
        <ol className="flex-1 min-w-0 list-none p-0 m-0">
          {spec.layers.map((l, i) => {
            const c = COLORS[l.color] ?? COLORS.slate
            const dim = (activeLayer !== null && activeLayer !== i) || upActive
            return (
              <li key={i} className="m-0">
                <div
                  className="flex flex-col sm:flex-row sm:items-center gap-3 border border-l-4 px-3 py-3 transition-opacity duration-300"
                  style={{ borderColor: c + '66', borderLeftColor: c, background: c + '12', opacity: dim ? 0.32 : 1 }}
                >
                  {/* layer name */}
                  <button
                    className="flex items-center gap-3 text-left sm:w-48 shrink-0 group"
                    onClick={() => { setStep(null); setPicked(layerFocus(i)) }}
                  >
                    <span className="w-9 h-9 shrink-0 flex items-center justify-center border" style={{ borderColor: c, background: c + '22' }}>
                      <Icon name={l.icon} size={18} color={c} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-mono text-sm font-semibold leading-tight group-hover:underline underline-offset-4">{l.name}</span>
                      {l.tag && <span className="block font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground mt-0.5">{l.tag}</span>}
                    </span>
                  </button>

                  {/* what lives in this layer */}
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                    {l.items.map((it, j) => (
                      <Chip key={j} item={it} color={c} onClick={() => { setStep(null); setPicked({ icon: it.icon, color: c, title: it.label, detail: it.detail ?? l.detail, link: l.link }) }} />
                    ))}
                    {l.side && (
                      <div className="flex flex-wrap items-center gap-2 border border-dashed px-2 py-1.5" style={{ borderColor: c + '88' }}>
                        <span className="font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">{l.side.label}</span>
                        {l.side.items.map((it, j) => (
                          <Chip key={j} item={it} color={c} small onClick={() => { setStep(null); setPicked({ icon: it.icon, color: c, title: it.label, detail: it.detail ?? l.detail, link: l.link }) }} />
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* the call going down to the next layer */}
                {i < spec.layers.length - 1 && (
                  <div className="flex items-center gap-2 h-9 pl-[1.35rem] transition-opacity duration-300" style={{ opacity: (activeLayer !== null && activeLayer !== i) || upActive ? 0.32 : 1 }}>
                    <ArrowDown size={16} className="text-muted-foreground shrink-0" aria-hidden />
                    {l.down && <span className="font-mono text-[11px] text-muted-foreground">{l.down}</span>}
                  </div>
                )}
              </li>
            )
          })}
        </ol>

        {/* the way back up: callbacks */}
        {spec.up && (
          <button
            className="hidden sm:flex flex-col items-center w-10 shrink-0 group transition-opacity duration-300"
            style={{ opacity: step !== null && !upActive ? 0.32 : 1 }}
            onClick={() => { setStep(null); setPicked(upFocus) }}
            aria-label={spec.up.label}
          >
            <ArrowUp size={18} style={{ color: COLORS.green }} />
            <span className="flex-1 w-px my-1" style={{ background: `repeating-linear-gradient(to bottom, ${COLORS.green} 0 6px, transparent 6px 11px)` }} />
            <span className="font-mono text-[11px] text-muted-foreground group-hover:text-foreground whitespace-nowrap [writing-mode:vertical-rl] rotate-180 py-2">
              {spec.up.label}
            </span>
          </button>
        )}
      </div>
    </Frame>
  )
}

function Chip({ item, color, small, onClick }: { item: Item; color: string; small?: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 border bg-background/60 hover:bg-background transition-colors font-mono ${small ? 'px-1.5 py-0.5 text-[11.5px]' : 'px-2 py-1 text-[12.5px]'}`}
      style={{ borderColor: color + '55' }}
    >
      <Icon name={item.icon} size={small ? 12 : 14} color={color} />
      {item.label}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Cycle ring: loops (the event loop's phases), with a hub in the middle
// ---------------------------------------------------------------------------
const RING = { w: 720, h: 540, cx: 360, cy: 270, r: 210, nodeW: 176, nodeH: 64 }

function CycleDiagram({ spec }: { spec: CycleSpec }) {
  const [picked, setPicked] = useState<Focus | null>(null)
  const [step, setStep] = useState<number | null>(null)
  const ring = COLORS[spec.color ?? 'purple'] ?? COLORS.purple
  const hub = COLORS[spec.center.color ?? 'green'] ?? COLORS.green
  const n = spec.phases.length
  const steps = n + 1 // every phase, then the hub

  const phaseFocus = useCallback((i: number): Focus => {
    const p = spec.phases[i]
    return { icon: p.icon, color: ring, title: `${i + 1}. ${p.name}`, detail: p.detail, link: spec.link, step: i }
  }, [spec.phases, spec.link, ring])
  const hubFocus: Focus = { icon: spec.center.icon, color: hub, title: spec.center.name, detail: spec.center.detail, link: spec.link, step: n }
  const focus = step !== null ? (step < n ? phaseFocus(step) : hubFocus) : picked

  // node centres, clockwise from the top
  const pts = useMemo(() => spec.phases.map((_, i) => {
    const a = (-90 + (360 / n) * i) * (Math.PI / 180)
    return { x: RING.cx + RING.r * Math.cos(a), y: RING.cy + RING.r * Math.sin(a), a }
  }), [spec.phases, n])

  // arc between two nodes, trimmed so it starts/ends outside the boxes
  const arc = (i: number) => {
    const gap = 0.36
    const a1 = pts[i].a + gap, a2 = pts[(i + 1) % n].a - gap + (i === n - 1 ? Math.PI * 2 : 0)
    const p = (a: number) => `${RING.cx + RING.r * Math.cos(a)} ${RING.cy + RING.r * Math.sin(a)}`
    return `M ${p(a1)} A ${RING.r} ${RING.r} 0 0 1 ${p(a2)}`
  }
  const isDim = (i: number) => step !== null && step !== i

  return (
    <Frame title={spec.title} steps={steps} focus={focus} step={step} setStep={setStep} onClear={() => setPicked(null)}>
      {/* wide screens: the ring */}
      <svg viewBox={`0 0 ${RING.w} ${RING.h}`} className="hidden sm:block w-full h-auto max-w-[720px] mx-auto" role="img" aria-label={spec.title}>
        <defs>
          <marker id="vd-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill={ring} />
          </marker>
          <path id="vd-orbit" d={`M ${RING.cx} ${RING.cy - RING.r} a ${RING.r} ${RING.r} 0 1 1 -0.01 0`} />
        </defs>

        {/* arrows between phases */}
        {pts.map((_, i) => (
          <path key={i} d={arc(i)} fill="none" stroke={ring} strokeWidth={2} markerEnd="url(#vd-arrow)"
            opacity={step !== null && step !== i && step !== (i + 1) % n ? 0.25 : 0.9} />
        ))}

        {/* a dot travelling round the loop */}
        {step === null && (
          <circle r={5} fill={ring} className="motion-reduce:hidden">
            <animateMotion dur="9s" repeatCount="indefinite"><mpath href="#vd-orbit" /></animateMotion>
          </circle>
        )}

        {/* the hub: microtasks after every callback */}
        <g className="cursor-pointer" opacity={step !== null && step !== n ? 0.3 : 1}
          onClick={() => { setStep(null); setPicked(hubFocus) }}>
          <circle cx={RING.cx} cy={RING.cy} r={92} fill={hub + '1c'} stroke={hub} strokeWidth={1.5} strokeDasharray="5 5" />
          <foreignObject x={RING.cx - 90} y={RING.cy - 60} width={180} height={120}>
            <div className="h-full flex flex-col items-center justify-center text-center gap-1 px-2">
              <Icon name={spec.center.icon} size={22} color={hub} />
              <span className="font-mono text-[13px] font-semibold leading-tight">{spec.center.name}</span>
              {spec.center.sub && <span className="font-mono text-[10.5px] leading-snug text-muted-foreground whitespace-pre-line">{spec.center.sub}</span>}
            </div>
          </foreignObject>
        </g>

        {/* the phases */}
        {spec.phases.map((p, i) => (
          <g key={i} className="cursor-pointer" opacity={isDim(i) ? 0.3 : 1} onClick={() => { setStep(null); setPicked(phaseFocus(i)) }}>
            <foreignObject x={pts[i].x - RING.nodeW / 2} y={pts[i].y - RING.nodeH / 2} width={RING.nodeW} height={RING.nodeH}>
              <div className="w-full h-full flex items-center gap-2.5 px-2.5 border border-l-4 bg-background hover:bg-code transition-colors"
                style={{ borderColor: ring + '77', borderLeftColor: ring }}>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">{i + 1}</span>
                <Icon name={p.icon} size={18} color={ring} />
                <span className="min-w-0">
                  <span className="block font-mono text-[13px] font-semibold leading-tight">{p.name}</span>
                  {p.sub && <span className="block font-mono text-[10.5px] text-muted-foreground leading-tight mt-0.5 truncate">{p.sub}</span>}
                </span>
              </div>
            </foreignObject>
          </g>
        ))}
      </svg>

      {/* narrow screens: the same loop as a list */}
      <ol className="sm:hidden list-none p-0 m-0">
        {spec.phases.map((p, i) => (
          <li key={i} className="m-0" style={{ opacity: isDim(i) ? 0.3 : 1 }}>
            <button onClick={() => { setStep(null); setPicked(phaseFocus(i)) }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 border border-l-4 bg-background text-left"
              style={{ borderColor: ring + '77', borderLeftColor: ring }}>
              <span className="font-mono text-[11px] text-muted-foreground">{i + 1}</span>
              <Icon name={p.icon} size={17} color={ring} />
              <span>
                <span className="block font-mono text-[13px] font-semibold">{p.name}</span>
                {p.sub && <span className="block font-mono text-[10.5px] text-muted-foreground">{p.sub}</span>}
              </span>
            </button>
            <div className="flex items-center gap-2 h-7 pl-5"><ArrowDown size={14} style={{ color: ring }} />
              {i === n - 1 && <span className="font-mono text-[11px] text-muted-foreground">back to 1</span>}
            </div>
          </li>
        ))}
        <li className="m-0" style={{ opacity: step !== null && step !== n ? 0.3 : 1 }}>
          <button onClick={() => { setStep(null); setPicked(hubFocus) }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 border border-dashed text-left"
            style={{ borderColor: hub, background: hub + '14' }}>
            <Icon name={spec.center.icon} size={17} color={hub} />
            <span>
              <span className="block font-mono text-[13px] font-semibold">{spec.center.name}</span>
              {spec.center.sub && <span className="block font-mono text-[10.5px] text-muted-foreground">{spec.center.sub}</span>}
            </span>
          </button>
        </li>
      </ol>

      {spec.footer && (
        <p className="mt-4 mb-0 font-mono text-[11.5px] text-muted-foreground text-center"><Rich text={spec.footer} /></p>
      )}
    </Frame>
  )
}

export function VisualDiagram({ spec }: { spec: VisualSpec }) {
  if (spec.type === 'layers') return <LayersDiagram spec={spec} />
  if (spec.type === 'cycle') return <CycleDiagram spec={spec} />
  return null
}
