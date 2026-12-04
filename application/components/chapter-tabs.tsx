'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

// Which tab is active in each tab group on the page. A tiny shared store so
// TabPanel and TableOfContents (separate client trees) stay in sync.
const active = new Map<number, number>()
const listeners = new Set<() => void>()
let version = 0

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function setActiveTab(group: number, index: number) {
  if (active.get(group) === index) return
  active.set(group, index)
  version++
  listeners.forEach((fn) => fn())
}

/** Re-renders when any tab changes; returns a lookup for the active tab of a group. */
export function useActiveTabs(): (group: number) => number {
  useSyncExternalStore(subscribe, () => version, () => 0)
  return (group) => active.get(group) ?? 0
}

// The last tab label the reader picked (e.g. "CommonJS") is remembered, and
// any tab group that has a tab with that label opens on it.
const STORAGE_KEY = 'nn_tabs'

interface ChapterTabsProps {
  group: number
  labels: string[]
  children: ReactNode
}

export function ChapterTabs({ group, labels, children }: ChapterTabsProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const current = useActiveTabs()(group)

  useEffect(() => {
    // Keep the sticky tab bar right under the sticky header, whatever its height
    const header = document.querySelector('header')
    const root = rootRef.current
    if (!header || !root) return
    const update = () => root.style.setProperty('--header-h', `${header.offsetHeight}px`)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(header)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    // A link to a heading inside a hidden tab (#some-heading) opens that tab
    const openHashTarget = () => {
      const id = decodeURIComponent(window.location.hash.slice(1))
      if (!id) return false
      const target = document.getElementById(id)
      const panel = target?.closest<HTMLElement>('[data-tab-panel]')
      if (!target || !panel || !rootRef.current?.contains(panel)) return false
      const [g, i] = panel.dataset.tabPanel!.split(':').map(Number)
      if (g !== group) return false
      setActiveTab(group, i)
      requestAnimationFrame(() => target.scrollIntoView())
      return true
    }

    if (!openHashTarget()) {
      const saved = localStorage.getItem(STORAGE_KEY)
      const i = saved ? labels.indexOf(saved) : -1
      if (i > 0) setActiveTab(group, i)
    }

    window.addEventListener('hashchange', openHashTarget)
    return () => window.removeEventListener('hashchange', openHashTarget)
  }, [group, labels])

  function select(i: number) {
    setActiveTab(group, i)
    localStorage.setItem(STORAGE_KEY, labels[i])
    // If the reader is deep inside the old tab, jump to the start of the new one
    const root = rootRef.current
    if (root && root.getBoundingClientRect().top < 0) root.scrollIntoView()
  }

  function onKeyDown(e: React.KeyboardEvent, i: number) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const next = (i + (e.key === 'ArrowRight' ? 1 : -1) + labels.length) % labels.length
    select(next)
    document.getElementById(`tab-${group}-${next}`)?.focus()
  }

  return (
    <div ref={rootRef} className="chapter-tabs my-8 scroll-mt-20">
      <div
        role="tablist"
        aria-label="Choose a version"
        className="chapter-tabs-bar no-print sticky top-[var(--header-h,57px)] z-20 -mx-1 px-1 bg-background flex flex-nowrap overflow-x-auto [scrollbar-width:none] border-b-2 border-foreground dark:border-border-light"
      >
        {labels.map((label, i) => {
          const selected = i === current
          return (
            <button
              key={label}
              id={`tab-${group}-${i}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`tabpanel-${group}-${i}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`shrink-0 whitespace-nowrap px-3 md:px-4 py-2.5 font-mono text-xs md:text-sm font-bold uppercase tracking-wider transition-colors duration-100 border-t-4 ${
                selected
                  ? 'bg-foreground text-background border-accent'
                  : 'text-muted-foreground border-transparent hover:bg-muted hover:text-foreground'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>
      {children}
    </div>
  )
}

interface TabPanelProps {
  id: string // "group:index"
  children: ReactNode
}

export function TabPanel({ id, children }: TabPanelProps) {
  const [group, index] = id.split(':').map(Number)
  const selected = useActiveTabs()(group) === index
  return (
    <div
      id={`tabpanel-${group}-${index}`}
      role="tabpanel"
      aria-labelledby={`tab-${group}-${index}`}
      data-tab-panel={id}
      hidden={!selected}
      className="chapter-tab-panel pt-2"
    >
      {children}
    </div>
  )
}
