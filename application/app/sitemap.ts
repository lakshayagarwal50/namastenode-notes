import type { MetadataRoute } from 'next'
import { getAllChapters } from '@/lib/chapters'
import { siteUrl } from '@/lib/site'

export default function sitemap(): MetadataRoute.Sitemap {
  // Built at deploy time, so "now" is when the content last changed.
  const lastModified = new Date()

  return [
    { url: siteUrl, lastModified, changeFrequency: 'weekly', priority: 1 },
    ...getAllChapters().map((ch) => ({
      url: `${siteUrl}/chapters/${ch.slug}`,
      lastModified,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
  ]
}
