import { execFileSync } from 'node:child_process'
import path from 'node:path'
import type { MetadataRoute } from 'next'
import { getAllChapters } from '@/lib/chapters'
import { siteUrl } from '@/lib/site'

// The notes live one level up from the app (see lib/chapters.ts).
const REPO_ROOT = path.join(process.cwd(), '..')

function git(args: string[]): string {
  try {
    return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}

/**
 * When the chapter's folder last changed, from git; undefined when unknown.
 * In a shallow clone (common on CI) the oldest fetched commit has no parent
 * and looks as if it added every file, so a parentless commit gives no date.
 */
function lastChanged(dirName: string): Date | undefined {
  const [hash, parents, date] = git(['log', '-1', '--format=%H|%P|%cI', '--', dirName]).split('|')
  if (!hash || !parents || !date) return undefined
  return new Date(date)
}

export default function sitemap(): MetadataRoute.Sitemap {
  const chapters = getAllChapters().map((ch) => ({
    url: `${siteUrl}/chapters/${ch.slug}`,
    lastModified: lastChanged(ch.dirName),
  }))
  // the home page lists every chapter, so it changes whenever one does
  const newest = chapters
    .map((c) => c.lastModified?.getTime() ?? 0)
    .reduce((a, b) => Math.max(a, b), 0)

  return [
    { url: siteUrl, lastModified: newest ? new Date(newest) : undefined },
    ...chapters,
  ]
}
