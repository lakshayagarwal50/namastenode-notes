// Tabbed sections in chapter notes.
//
// A README can split a part of the page into tabs with HTML comments, each on
// its own line:
//
//   <!-- tabs -->
//   <!-- tab: ES Modules -->
//   ...markdown...
//   <!-- tab: CommonJS -->
//   ...markdown...
//   <!-- /tabs -->
//
// GitHub hides the comments and shows the tabs one after another; the site
// shows one tab at a time. Shared by lib/chapters.ts (TOC headings) and
// components/markdown-renderer.tsx (rendering), so both agree on numbering.

export const TABS_OPEN_RE = /^<!--\s*tabs\s*-->\s*$/
export const TAB_RE = /^<!--\s*tab:\s*(.+?)\s*-->\s*$/
export const TABS_CLOSE_RE = /^<!--\s*\/tabs\s*-->\s*$/

export interface TabRef {
  group: number // which tab group on the page (0-based, in document order)
  index: number // which tab inside that group (0-based)
}

/** Walks the markdown line by line, telling `onLine` which tab (if any) each line is in. */
export function walkTabs(
  markdown: string,
  onLine: (line: string, tab: TabRef | null, marker: 'open' | 'tab' | 'close' | null) => void
): void {
  let group = -1
  let index = -1
  let inFence = false

  for (const line of markdown.split('\n')) {
    if (/^```/.test(line)) inFence = !inFence
    if (!inFence) {
      if (TABS_OPEN_RE.test(line)) {
        group++
        index = -1
        onLine(line, null, 'open')
        continue
      }
      const tab = line.match(TAB_RE)
      if (tab && group >= 0) {
        index++
        onLine(line, { group, index }, 'tab')
        continue
      }
      if (TABS_CLOSE_RE.test(line)) {
        index = -1
        onLine(line, null, 'close')
        continue
      }
    }
    onLine(line, index >= 0 ? { group, index } : null, null)
  }
}

/**
 * Replaces tab markers with HTML wrappers the renderer understands:
 * <div data-tabs="g" data-labels="..."> holding one <div data-tab-panel="g:i"> per tab.
 * Blank lines around every tag keep the markdown inside them parsed as markdown.
 */
export function tabsToHtml(markdown: string): string {
  // First pass: collect each group's labels
  const labels: string[][] = []
  walkTabs(markdown, (line, tab, marker) => {
    if (marker === 'open') labels.push([])
    if (marker === 'tab' && tab) labels[tab.group].push(line.match(TAB_RE)![1])
  })
  if (labels.length === 0) return markdown

  const out: string[] = []
  let panelOpen = false
  let g = -1
  walkTabs(markdown, (line, tab, marker) => {
    if (marker === 'open') {
      g++
      out.push(`<div data-tabs="${g}" data-labels="${encodeURIComponent(JSON.stringify(labels[g]))}">`, '')
    } else if (marker === 'tab' && tab) {
      if (panelOpen) out.push('', '</div>', '')
      out.push(`<div data-tab-panel="${tab.group}:${tab.index}">`, '')
      panelOpen = true
    } else if (marker === 'close') {
      if (panelOpen) out.push('', '</div>', '')
      panelOpen = false
      out.push('</div>', '')
    } else {
      out.push(line)
    }
  })
  return out.join('\n')
}
