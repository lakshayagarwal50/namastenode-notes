import type { Metadata } from 'next'
import Link from 'next/link'
import { getSeasons } from '@/lib/chapters'
import { ChapterCompletionBadge } from '@/components/chapter-completion-badge'
import { JsonLd } from '@/components/json-ld'
import { siteDescription, siteName, siteUrl } from '@/lib/site'

export const metadata: Metadata = {
  alternates: { canonical: '/' },
}

export default function Home() {
  const seasons = getSeasons()
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', name: siteName, url: siteUrl, description: siteDescription, inLanguage: 'en' },
      {
        '@type': 'ItemList',
        name: `${siteName}: all chapters`,
        itemListElement: seasons.flatMap((season) => season.chapters).map((ch, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: `Chapter ${ch.number}: ${ch.title}`,
          url: `${siteUrl}/chapters/${ch.slug}`,
        })),
      },
    ],
  }

  return (
    <div className="max-w-4xl mx-auto px-6 md:px-12 py-10 md:py-16">
      <JsonLd data={structuredData} />
      {/* Hero */}
      <header className="mb-14">
        <p className="font-mono text-xs tracking-widest uppercase mb-4">
          A Complete Learning Resource
        </p>
        <h1 className="font-heading text-6xl sm:text-7xl md:text-8xl lg:text-9xl font-black tracking-tighter leading-none">
          NAMASTE
          <br />
          NODE.JS
        </h1>
        <div className="h-2 bg-foreground mt-8 mb-6" />
        <p className="font-body text-lg md:text-xl leading-relaxed max-w-2xl">
          38 chapters across 3 seasons. From the fundamentals of the V8 engine
          and event loop to building and deploying a full-stack application.
        </p>
      </header>

      {/* Seasons */}
      {seasons.map((season) => (
        <section key={season.number} className="mb-14 pl-4 border-l-4 border-accent">
          <div className="flex items-baseline gap-4 mb-2">
            <span className="font-mono text-xs tracking-widest uppercase text-accent">
              Season {String(season.number).padStart(2, '0')}
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              {season.chapters.length} chapters
            </span>
          </div>
          <h2 className="font-heading text-3xl md:text-4xl font-bold tracking-tight mb-2">
            {season.number === 1 && 'Foundations'}
            {season.number === 2 && 'Building DevTinder'}
            {season.number === 3 && 'Deployment'}
          </h2>
          <p className="font-body text-muted-foreground mb-6">
            {season.description}
          </p>
          <div className="h-1 bg-foreground mb-6" />

          <div className="grid grid-cols-1 md:grid-cols-2">
            {season.chapters.map((ch) => (
              <Link
                key={ch.slug}
                href={`/chapters/${ch.slug}`}
                className="relative group block border border-border dark:border-border-light p-5 -mt-px -ml-px hover:bg-foreground hover:text-background transition-colors duration-100"
              >
                <ChapterCompletionBadge slug={ch.slug} />
                <span className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground group-hover:text-background/60 dark:group-hover:text-background/60">
                  {ch.number}
                </span>
                <h3 className="font-heading text-base font-semibold mt-1 leading-snug">
                  {ch.title}
                </h3>
                <span className="block font-mono text-5xl font-black leading-none mt-3 text-foreground/5 dark:text-foreground/5 group-hover:text-background/10 dark:group-hover:text-background/10 select-none" aria-hidden="true">
                  {ch.number}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}

    </div>
  )
}
