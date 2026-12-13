// /llms.txt: a plain-text map of the site for AI tools (llmstxt.org format):
// every chapter with its summary and a link to its markdown version.
import { chapterSummary, getChapterBySlug, getSeasons } from '@/lib/chapters'
import { chapterMarkdownUrl } from '@/lib/ai-markdown'
import { siteDescription, siteName, siteUrl } from '@/lib/site'

export const dynamic = 'force-static'

export function GET() {
  const lines = [
    `# ${siteName}`,
    '',
    `> ${siteDescription}`,
    '',
    `Every chapter is a web page (${siteUrl}/chapters/<slug>) and also plain markdown (the links below). Read the chapters in order: each one builds on the previous ones.`,
    '',
  ]
  for (const season of getSeasons()) {
    lines.push(`## ${season.label}`, '')
    for (const ch of season.chapters) {
      const full = getChapterBySlug(ch.slug)
      const summary = full ? chapterSummary(full.content, 220) : ''
      lines.push(`- [Chapter ${ch.number}: ${ch.title}](${chapterMarkdownUrl(ch.slug)}): ${summary}`)
    }
    lines.push('')
  }
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
