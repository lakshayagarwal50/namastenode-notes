'use client'

import { useEffect, useState } from 'react'
import type { TocHeading } from '@/types/chapter'
import { useActiveTabs } from './chapter-tabs'

interface TableOfContentsProps {
  headings: TocHeading[]
}

export function TableOfContents({ headings: allHeadings }: TableOfContentsProps) {
  // Only list headings of the tabs that are currently open
  const activeTab = useActiveTabs()
  const headings = allHeadings.filter((h) => !h.tab || activeTab(h.tab.group) === h.tab.index)
  const visibleKey = headings.map((h) => h.slug).join('|')
  const [activeId, setActiveId] = useState<string>('')
  const [scrollPct, setScrollPct] = useState(0)

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id)
          }
        }
      },
      { rootMargin: '-80px 0px -80% 0px' }
    )

    headings.forEach((h) => {
      const el = document.getElementById(h.slug)
      if (el) observer.observe(el)
    })

    function onScroll() {
      const scrollable = document.body.scrollHeight - window.innerHeight
      setScrollPct(scrollable > 0 ? Math.round((window.scrollY / scrollable) * 100) : 0)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleKey])

  if (headings.length === 0) return null

  return (
    <nav className="sticky top-24">
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-mono text-xs font-bold uppercase tracking-widest">
          On this page
        </h4>
        <span className="font-mono text-[9px] text-muted-foreground tabular-nums">
          {scrollPct}%
        </span>
      </div>
      <div className="h-px bg-foreground dark:bg-border-light mb-4 relative overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 bg-accent transition-all duration-150"
          style={{ width: `${scrollPct}%` }}
        />
      </div>
      <ul className="space-y-0.5">
        {headings.map((h) => (
          <li key={h.slug}>
            <a
              href={`#${h.slug}`}
              style={{ paddingLeft: `${(h.level - 2) * 12}px` }}
              className={`block text-sm py-1 px-2 font-body transition-colors duration-100 ${
                activeId === h.slug
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:bg-foreground hover:text-background'
              }`}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
