// Every chapter as plain markdown at /md/<slug>.md, built ahead of time like
// the rest of the site. AI tools read this far more reliably than the HTML.
import { getAllChapters, getChapterBySlug } from '@/lib/chapters'
import { chapterAsMarkdown } from '@/lib/ai-markdown'

export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams() {
  return getAllChapters().map((ch) => ({ file: `${ch.slug}.md` }))
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params
  const chapter = getChapterBySlug(file.replace(/\.md$/, ''))
  if (!chapter) return new Response('Not found', { status: 404 })
  return new Response(chapterAsMarkdown(chapter), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  })
}
