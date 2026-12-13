import fs from 'fs'
import path from 'path'
import type { Chapter, ChapterMeta, TocHeading, Season } from '@/types/chapter'
import { walkTabs } from './tabs'

const CONTENT_ROOT = path.join(process.cwd(), '..')

function getAllChapterDirs(): string[] {
  const entries = fs.readdirSync(CONTENT_ROOT, { withFileTypes: true })
  return entries
    .filter((e) => e.isDirectory() && e.name.startsWith('Chapter'))
    .map((e) => e.name)
    .sort((a, b) => {
      const aKey = getSortKey(a)
      const bKey = getSortKey(b)
      if (aKey.season !== bKey.season) return aKey.season - bKey.season
      return aKey.num - bKey.num
    })
}

// "5" → "05", "10.1" → "10.1" (only the whole-number part is padded).
// Decimal numbers let a new chapter sit between two old ones without renumbering
// (and so without changing any existing slug).
function padNum(n: string): string {
  return n.replace(/^\d+/, (d) => d.padStart(2, '0'))
}

function getSortKey(dirName: string): { season: number; num: number } {
  const match = dirName.match(/^Chapter\s+(S(\d)\s+)?(\d+(?:\.\d+)?)/)
  if (!match) return { season: 1, num: 0 }
  const season = match[2] ? parseInt(match[2]) : 1
  const num = parseFloat(match[3])
  return { season, num }
}

function parseDirName(dirName: string): {
  season: 1 | 2 | 3
  number: string
  title: string
} {
  // Pattern: "Chapter (S2 |S3 )?(\d+)\s*[-\s]+\s*(.*)"
  const match = dirName.match(
    /^Chapter\s+(S(\d)\s+)?(\d+(?:\.\d+)?)\s*[-–]\s*(.+)$/
  )
  if (match) {
    const season = (match[2] ? parseInt(match[2]) : 1) as 1 | 2 | 3
    const num = padNum(match[3])
    const number = season === 1 ? num : `S${season} ${num}`
    const title = match[4].trim()
    return { season, number, title }
  }

  // Fallback for dirs without dash separator like "Chapter S2 01 Microservices..."
  const fallback = dirName.match(
    /^Chapter\s+(S(\d)\s+)?(\d+(?:\.\d+)?)\s+(.+)$/
  )
  if (fallback) {
    const season = (fallback[2] ? parseInt(fallback[2]) : 1) as 1 | 2 | 3
    const num = padNum(fallback[3])
    const number = season === 1 ? num : `S${season} ${num}`
    const title = fallback[4].trim()
    return { season, number, title }
  }

  return { season: 1, number: '00', title: dirName }
}

export function dirNameToSlug(dirName: string): string {
  const { season, number, title } = parseDirName(dirName)
  // number is "01" (season 1) or "S2 01" → prefix "01" / "s2-01"
  const prefix = (season === 1 ? number : `s${season}-${number.split(' ')[1]}`).replace('.', '-')
  const titleSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return `${prefix}-${titleSlug}`
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]*>/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

/** Markdown to plain text, for descriptions: links keep their text, formatting goes. */
function markdownToPlain(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, '$1$2')
    .replace(/\*([^*]+)\*|_([^_]+)_/g, '$1$2')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * A chapter's one-line summary, for meta descriptions: the first plain
 * paragraph after the title (every chapter opens with one), cut to about
 * `max` characters at a word boundary.
 */
export function chapterSummary(content: string, max = 160): string {
  const para = content
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .find((b) => b && !/^(>|#|<|```|\||[-*] |\d+\. )/.test(b))
  const text = markdownToPlain(para ?? '')
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '') + '…'
}

function computeReadTime(content: string): number {
  const words = content.trim().split(/\s+/).length
  return Math.max(1, Math.ceil(words / 200))
}

function extractHeadings(markdown: string): TocHeading[] {
  const headings: TocHeading[] = []
  const slugCount = new Map<string, number>()

  walkTabs(markdown, (line, tab) => {
    const match = line.match(/^(#{2,4})\s+(.+?)\s*$/)
    if (!match) return

    const level = match[1].length
    // Strip ** bold markers and other markdown formatting
    const text = match[2]
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      .trim()

    const base = slugify(text)
    const count = slugCount.get(base) ?? 0
    slugCount.set(base, count + 1)
    const slug = count === 0 ? base : `${base}-${count}`

    headings.push(tab ? { text, slug, level, tab } : { text, slug, level })
  })

  return headings
}

function getSeasonLabel(season: 1 | 2 | 3): string {
  const labels: Record<number, string> = {
    1: 'Season 1',
    2: 'Season 2',
    3: 'Season 3',
  }
  return labels[season]
}

export function getChapterBySlug(slug: string): Chapter | null {
  const dirs = getAllChapterDirs()
  const dirName = dirs.find((d) => dirNameToSlug(d) === slug)

  if (!dirName) {
    return null
  }

  const readmePath = path.join(CONTENT_ROOT, dirName, 'README.md')
  // The README's leading "# Chapter ..." H1 is for GitHub; the page header
  // already shows the title, so drop it here.
  const content = fs.readFileSync(readmePath, 'utf-8').replace(/^\s*# [^\n]*\n+/, '')
  const { season, number, title } = parseDirName(dirName)
  const headings = extractHeadings(content)

  return {
    slug,
    dirName,
    title,
    number,
    season,
    seasonLabel: getSeasonLabel(season),
    content,
    headings,
    readTime: computeReadTime(content),
  }
}

export function getSearchIndex() {
  return getAllChapters().map((ch) => ({
    slug: ch.slug,
    title: ch.title,
    number: ch.number,
    seasonLabel: ch.seasonLabel,
  }))
}

export function getAllChapters(): ChapterMeta[] {
  const dirs = getAllChapterDirs()
  return dirs.map((dirName) => {
    const { season, number, title } = parseDirName(dirName)
    const readmePath = path.join(CONTENT_ROOT, dirName, 'README.md')
    let readTime = 1
    try {
      const content = fs.readFileSync(readmePath, 'utf-8')
      readTime = computeReadTime(content)
    } catch {}
    return {
      slug: dirNameToSlug(dirName),
      dirName,
      title,
      number,
      season,
      seasonLabel: getSeasonLabel(season),
      readTime,
    }
  })
}

export function getSeasons(): Season[] {
  const chapters = getAllChapters()

  const seasonDescriptions: Record<number, string> = {
    1: 'Foundations of Node.js — Runtime, V8 Engine, libuv, Event Loop, Servers & Databases',
    2: 'Building DevTinder — Full-stack application with Express, MongoDB, Authentication & React UI',
    3: 'Deployment & DevOps — AWS, Nginx, Custom Domains',
  }

  const grouped = new Map<number, ChapterMeta[]>()
  for (const ch of chapters) {
    const existing = grouped.get(ch.season) || []
    existing.push(ch)
    grouped.set(ch.season, existing)
  }

  return ([1, 2, 3] as const).map((num) => ({
    number: num,
    label: `Season ${num}`,
    description: seasonDescriptions[num],
    chapters: grouped.get(num) || [],
  }))
}
