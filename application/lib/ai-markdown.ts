// Chapters as plain markdown for AI tools (served by app/md/[file]/route.ts
// and indexed by app/llms.txt/route.ts). The README links are relative
// GitHub paths; outside the repo they'd be dead, so they become absolute.
import { dirNameToSlug, type getChapterBySlug } from '@/lib/chapters'
import { siteUrl } from '@/lib/site'

type Chapter = NonNullable<ReturnType<typeof getChapterBySlug>>

const REPO_BLOB = 'https://github.com/lakshayagarwal50/namastenode-notes/blob/main'
const IMAGE_RE = /\.(png|jpe?g|gif|svg|webp)$/i

export function chapterMarkdownUrl(slug: string): string {
  return `${siteUrl}/md/${slug}.md`
}

function absolute(href: string, chapter: Chapter): string {
  // ../Chapter 09 - .../README.md#anchor  →  https://site/chapters/09-...#anchor
  const other = href.match(/^\.\.\/(Chapter[^/#]+)\/?(?:README\.md)?(#.*)?$/)
  if (other) {
    try {
      return `${siteUrl}/chapters/${dirNameToSlug(decodeURIComponent(other[1]))}${other[2] ?? ''}`
    } catch {
      return href
    }
  }
  if (href.startsWith('./') || !/^([a-z]+:|#|\/)/i.test(href)) {
    const rel = decodeURIComponent(href.replace(/^\.\//, ''))
    // images are copied to /chapter-images/<slug>/ at build (scripts/copy-chapter-images.mjs)
    if (IMAGE_RE.test(rel)) return `${siteUrl}/chapter-images/${chapter.slug}/${rel.replace(/^images\//, '')}`
    // anything else (e.g. ./Code/server.js) lives in the repo
    return `${REPO_BLOB}/${encodeURI(chapter.dirName)}/${encodeURI(rel)}`
  }
  return href
}

export function chapterAsMarkdown(chapter: Chapter): string {
  const body = chapter.content.replace(/(\]\()([^)\s]+)(\))/g, (_m, open: string, href: string, close: string) =>
    open + absolute(href, chapter) + close,
  )
  return [
    `# Chapter ${chapter.number}: ${chapter.title}`,
    '',
    `> ${chapter.seasonLabel}, Namaste Node.js. Web version: ${siteUrl}/chapters/${chapter.slug}`,
    '',
    body.trim(),
    '',
  ].join('\n')
}
