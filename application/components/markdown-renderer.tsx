import React from 'react'
import type { ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeSlug from 'rehype-slug'
import rehypeRaw from 'rehype-raw'
import { codeToHtml } from 'shiki'
import type { Components } from 'react-markdown'
import { CopyButton } from './copy-button'
import { HeadingAnchor } from './heading-anchor'
import { MermaidDiagram } from './mermaid-diagram'
import { VisualDiagram } from './visual-diagram'
import { ChapterTabs, TabPanel } from './chapter-tabs'
import { dirNameToSlug } from '@/lib/chapters'
import { tabsToHtml } from '@/lib/tabs'

interface MarkdownRendererProps {
  content: string
  chapterSlug: string
}

const CALLOUT_TYPES = {
  NOTE:      { label: 'Note',      borderColor: 'border-[#2563EB]', bgColor: 'bg-[#2563EB]/[0.07]', textColor: 'text-[#1D4ED8] dark:text-[#7AA7F5]' },
  TIP:       { label: 'Tip',       borderColor: 'border-[#16A34A]', bgColor: 'bg-[#16A34A]/[0.07]', textColor: 'text-[#15803D] dark:text-[#6FCF8E]' },
  WARNING:   { label: 'Warning',   borderColor: 'border-[#D97706]', bgColor: 'bg-[#D97706]/[0.08]', textColor: 'text-[#B45309] dark:text-[#E9A951]' },
  IMPORTANT: { label: 'Important', borderColor: 'border-[#DC2626]', bgColor: 'bg-[#DC2626]/[0.07]', textColor: 'text-[#B91C1C] dark:text-[#EF8A8A]' },
  CAUTION:   { label: 'Caution',   borderColor: 'border-[#EA580C]', bgColor: 'bg-[#EA580C]/[0.07]', textColor: 'text-[#C2410C] dark:text-[#F0A070]' },
} as const

type CalloutType = keyof typeof CALLOUT_TYPES

function parseCalloutType(children: ReactNode): CalloutType | null {
  const text = extractText(children).trimStart()
  const match = text.match(/^\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]/)
  return match ? (match[1] as CalloutType) : null
}

function stripCalloutMarker(children: ReactNode): ReactNode {
  if (Array.isArray(children)) {
    // Skip leading whitespace-only text nodes (react-markdown emits "\n"
    // before the first paragraph) so the marker is stripped where it lives.
    const items = children as ReactNode[]
    const idx = items.findIndex((c) => !(typeof c === 'string' && c.trim() === ''))
    if (idx === -1) return children
    return items
      .map((c, i) => (i === idx ? stripCalloutMarker(c) : c))
      .filter((c) => c !== '' && c != null && c !== false)
  }
  if (typeof children === 'string') {
    return children.replace(/^\s*\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]\s*/, '')
  }
  if (children && typeof children === 'object' && 'props' in children) {
    const el = children as React.ReactElement<{ children?: ReactNode }>
    return React.cloneElement(el, {}, stripCalloutMarker(el.props.children))
  }
  return children
}

function extractText(node: ReactNode): string {
  if (typeof node === 'string') return node
  if (typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractText).join('')
  if (node && typeof node === 'object' && 'props' in node) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return extractText((node as any).props?.children)
  }
  return ''
}

// A diagram's walkthrough is a <details> block placed right after its
// ```mermaid fence. GitHub shows it as a collapsible section; the site moves
// it into the diagram's full-screen view instead of rendering it inline.
const WALKTHROUGH_RE = /\s*<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>[ \t]*\n?/y

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/^\s*Walkthrough:\s*/i, '').trim()
}

async function highlightCodeBlocks(markdown: string): Promise<string> {
  const fenceRe = /^```(\w*)\n([\s\S]*?)^```/gm
  let result = ''
  let last = 0

  let match: RegExpExecArray | null
  while ((match = fenceRe.exec(markdown)) !== null) {
    const lang = match[1] || 'text'
    const code = match[2].replace(/\n$/, '')
    let end = fenceRe.lastIndex
    let replacement: string

    if (lang === 'diagram') {
      // Hand-laid-out diagram (components/visual-diagram.tsx): JSON spec.
      // Chapter links inside it are GitHub-style paths; map them to site URLs.
      try {
        const spec = JSON.parse(code, (key, value) =>
          key === 'href' && typeof value === 'string' ? resolveChapterHref(value) : value)
        replacement = `<div data-visual="${encodeURIComponent(JSON.stringify(spec))}"></div>\n`
      } catch (err) {
        throw new Error(`Invalid \`\`\`diagram JSON: ${(err as Error).message}`)
      }
    } else if (lang === 'mermaid') {
      let attrs = `data-mermaid="${encodeURIComponent(code)}"`
      WALKTHROUGH_RE.lastIndex = end
      const walk = WALKTHROUGH_RE.exec(markdown)
      if (walk) {
        attrs += ` data-title="${encodeURIComponent(stripTags(walk[1]))}"`
        // resolve chapter links here: the steps are rendered client-side
        const stepsMd = walk[2].trim().replace(/\]\((\.\.\/Chapter[^)\s]+)\)/g, (_m, h: string) => `](${resolveChapterHref(h)})`)
        attrs += ` data-steps="${encodeURIComponent(stepsMd)}"`
        end = WALKTHROUGH_RE.lastIndex
        fenceRe.lastIndex = end
      }
      replacement = `<div ${attrs}></div>\n`
    } else {
      try {
        const htmlLight = await codeToHtml(code, { lang, theme: 'github-light' })
        const htmlDark  = await codeToHtml(code, { lang, theme: 'github-dark' })
        replacement = `<div data-shiki><div class="shiki-light">${htmlLight}</div><div class="shiki-dark">${htmlDark}</div></div>`
      } catch {
        replacement = match[0]
      }
    }

    result += markdown.slice(last, match.index) + replacement
    last = end
  }

  return result + markdown.slice(last)
}

// Notes link to each other with GitHub-style relative paths, e.g.
// ../Chapter%2009%20-%20libuv%20%26%20event%20loop/README.md#phases
// Map those to the site's own /chapters/<slug> URLs.
function resolveChapterHref(href: string): string {
  const m = href.match(/^\.\.\/(Chapter[^/#]+)\/?(?:README\.md)?(#.*)?$/)
  if (!m) return href
  try {
    return `/chapters/${dirNameToSlug(decodeURIComponent(m[1]))}${m[2] ?? ''}`
  } catch {
    return href
  }
}

export async function MarkdownRenderer({ content, chapterSlug }: MarkdownRendererProps) {
  const processedContent = await highlightCodeBlocks(tabsToHtml(content))

  const components: Components = {
    h1: ({ children, node: _node, ...props }) => (
      <h1 className="font-heading text-4xl md:text-5xl font-black tracking-tight mt-12 mb-6 leading-tight" {...props}>
        {children}
      </h1>
    ),
    h2: ({ children, id, node: _node, ...props }) => (
      <h2 id={id} className="group font-heading text-2xl md:text-3xl font-bold tracking-tight mt-10 mb-4 pb-2 border-b-2 border-border dark:border-border-light break-words" {...props}>
        {children}
        {id && <HeadingAnchor id={id} />}
      </h2>
    ),
    h3: ({ children, id, node: _node, ...props }) => (
      <h3 id={id} className="group font-heading text-xl md:text-2xl font-bold mt-8 mb-3 break-words" {...props}>
        {children}
        {id && <HeadingAnchor id={id} />}
      </h3>
    ),
    h4: ({ children, id, node: _node, ...props }) => (
      <h4 id={id} className="group font-heading text-lg font-semibold mt-6 mb-2 break-words" {...props}>
        {children}
        {id && <HeadingAnchor id={id} />}
      </h4>
    ),
    p: ({ children }) => (
      <p className="font-body text-base leading-relaxed mb-4">{children}</p>
    ),
    ul: ({ children }) => (
      <ul className="list-disc list-outside pl-6 mb-4 space-y-1.5 font-body text-base leading-relaxed">
        {children}
      </ul>
    ),
    ol: ({ children }) => (
      <ol className="list-decimal list-outside pl-6 mb-4 space-y-1.5 font-body text-base leading-relaxed">
        {children}
      </ol>
    ),
    li: ({ children }) => (
      <li className="leading-relaxed">{children}</li>
    ),
    div: ({ children, node: _node, ...props }) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const p0 = props as any
      // Tab groups: <!-- tabs --> markers, converted by tabsToHtml()
      if (typeof p0['data-tabs'] === 'string') {
        return (
          <ChapterTabs group={Number(p0['data-tabs'])} labels={JSON.parse(decodeURIComponent(p0['data-labels']))}>
            {children}
          </ChapterTabs>
        )
      }
      if (typeof p0['data-tab-panel'] === 'string') {
        return <TabPanel id={p0['data-tab-panel']}>{children}</TabPanel>
      }
      if (typeof p0['data-visual'] === 'string') {
        return <VisualDiagram spec={JSON.parse(decodeURIComponent(p0['data-visual']))} />
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mermaidSrc = (props as any)['data-mermaid']
      if (typeof mermaidSrc === 'string') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const p = props as any
        return (
          <MermaidDiagram
            code={decodeURIComponent(mermaidSrc)}
            title={p['data-title'] ? decodeURIComponent(p['data-title']) : undefined}
            steps={p['data-steps'] ? decodeURIComponent(p['data-steps']) : undefined}
          />
        )
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const isShiki = (props as any)['data-shiki'] !== undefined
      if (isShiki) {
        const rawText = extractText(children)
        return (
          <div className="relative mb-6">
            <CopyButton text={rawText} />
            <div className="overflow-x-auto bg-code border border-border-light border-l-[3px] border-l-accent px-5 pb-5 pt-10 shiki-wrapper">
              {children}
            </div>
          </div>
        )
      }
      return <div {...props}>{children}</div>
    },
    pre: ({ children, className }) => {
      // Shiki-generated pre — parent div renderer already wrapped it
      if (className?.includes('shiki')) {
        return <pre className={className}>{children}</pre>
      }
      // Fallback plain code block (Shiki failed or no language specified)
      const rawText = extractText(children)
      return (
        <div className="relative mb-6">
          <CopyButton text={rawText} />
          <pre className="overflow-x-auto bg-code border border-border-light border-l-[3px] border-l-accent p-5 font-mono text-sm leading-7 pt-10">
            {children}
          </pre>
        </div>
      )
    },
    code: ({ className, children, node: _node, ...props }) => {
      const isBlock = className?.startsWith('language-')
      if (isBlock) {
        return (
          <code className="font-mono" {...props}>
            {children}
          </code>
        )
      }
      return (
        <code className="font-mono text-sm bg-[#f0f4f0] dark:bg-[#1A2A1A] dark:text-[#A8D8A8] border border-border-light dark:border-[#3A4A3A] px-1.5 py-0.5">
          {children}
        </code>
      )
    },
    table: ({ children }) => (
      <div className="overflow-x-auto mb-6">
        <table className="w-full border-collapse border-2 border-border dark:border-border-light font-body text-sm">
          {children}
        </table>
      </div>
    ),
    thead: ({ children }) => (
      <thead className="bg-foreground text-background">{children}</thead>
    ),
    th: ({ children }) => (
      <th className="border border-border dark:border-border-light p-3 text-left font-heading font-bold">
        {children}
      </th>
    ),
    td: ({ children }) => (
      <td className="border border-border dark:border-border-light p-3">{children}</td>
    ),
    img: ({ src, alt }) => {
      if (!src || typeof src !== 'string') return null
      let imageSrc = src
      if (src.startsWith('./')) {
        const cleaned = decodeURIComponent(src)
          .replace('./', '')
          .replace(/^images\//, '')
        imageSrc = `/chapter-images/${chapterSlug}/${cleaned}`
      } else if (!src.startsWith('http') && !src.startsWith('/')) {
        const cleaned = decodeURIComponent(src)
          .replace(/^images\//, '')
        imageSrc = `/chapter-images/${chapterSlug}/${cleaned}`
      }
      return (
        <span className="block my-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageSrc}
            alt={alt || ''}
            className="max-w-full border-2 border-border"
          />
        </span>
      )
    },
    hr: () => <div className="h-1 bg-foreground my-8" />,
    a: ({ href: rawHref, children }) => {
      const href = rawHref ? resolveChapterHref(rawHref) : rawHref
      return (
      <a
        href={href}
        className="underline underline-offset-4 decoration-1 hover:bg-foreground hover:text-background hover:no-underline px-0.5 transition-colors duration-100"
        target={href?.startsWith('http') ? '_blank' : undefined}
        rel={href?.startsWith('http') ? 'noopener noreferrer' : undefined}
      >
        {children}
      </a>
      )
    },
    // Interview questions: <details><summary>question</summary> answer </details>
    details: ({ children }) => (
      <details className="group/qa mb-3 border border-border-light bg-background open:bg-muted/40 [&_p:last-child]:mb-0">
        {children}
      </details>
    ),
    summary: ({ children }) => (
      <summary className="cursor-pointer select-none list-none px-4 py-3 font-body text-base font-semibold flex gap-3 items-baseline hover:bg-muted [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="font-mono text-accent text-sm transition-transform duration-150 group-open/qa:rotate-90">▸</span>
        <span className="flex-1">{children}</span>
      </summary>
    ),
    blockquote: ({ children }) => {
      const calloutType = parseCalloutType(children)
      if (calloutType) {
        const config = CALLOUT_TYPES[calloutType]
        const body = stripCalloutMarker(children)
        return (
          <div className={`border-l-4 ${config.borderColor} ${config.bgColor} pl-4 pr-4 py-3 my-6 not-italic`}>
            <div className={`font-mono text-[11px] tracking-widest uppercase font-bold mb-2 ${config.textColor}`}>
              {config.label}
            </div>
            <div className="font-body text-foreground text-base leading-relaxed">
              {body}
            </div>
          </div>
        )
      }
      return (
        <blockquote className="border-l-4 border-border dark:border-border-light pl-6 my-6 font-body italic text-muted-foreground">
          {children}
        </blockquote>
      )
    },
    strong: ({ children }) => (
      <strong className="font-bold">{children}</strong>
    ),
  }

  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeSlug, rehypeRaw]}
      components={components}
    >
      {processedContent}
    </ReactMarkdown>
  )
}
