# CLAUDE.md — Namaste Node.js Documentation App

This file gives Claude (and any AI assistant) the context needed to work effectively on this Next.js documentation app.

## What this app is

A statically generated documentation site built with Next.js 16. It reads Node.js learning notes from the parent repository and presents them as a navigable, readable documentation site. There are 38 chapters total across 3 seasons.

The app lives at: `Namaste-Nodejs/application/`
The parent repo root (content source) is: `Namaste-Nodejs/` (one level up via `process.cwd() + '/...'`)

## Content source — read this carefully

Content is NOT stored inside `application/`. It is read at build time from the parent repository:

| Season | Source | How parsed |
|--------|--------|------------|
| Season 1 (16 chapters) | `../Chapter 01 - Title/README.md` … `../Chapter 13 - Title/README.md`, plus `10.1`, `11.1`, `11.2` | Directory scan — each directory is one chapter page |
| Season 2 (19 chapters) | `../Chapter S2 01 Title/README.md` … `../Chapter S2 19 Title/README.md` | Same directory scan, `S2` prefix distinguishes season |
| Season 3 (3 chapters) | `../Chapter S3 01 Title/README.md` … `../Chapter S3 03 Title/README.md` | Same pattern, `S3` prefix |

The entire parsing logic lives in `lib/chapters.ts`. Do NOT move content files into `application/`.

## Directory naming convention

Chapter directories are inconsistent — some have dash separators, some don't. The parser handles both:

```
Pattern 1 (with dash):    Chapter 01 - Introduction to NodeJs
Pattern 2 (no dash):      Chapter 02 JS on the Server
Season 2 (no dash):       Chapter S2 01 Microservices vs Monolith - How to build a project
Season 3:                 Chapter S3 01 Lanching an AWS Instance and Deploying frontend
```

Primary regex: `/^Chapter\s+(S(\d)\s+)?(\d+(?:\.\d+)?)\s*[-–]\s*(.+)$/`
Fallback regex: `/^Chapter\s+(S(\d)\s+)?(\d+(?:\.\d+)?)\s+(.+)$/`

Both are handled in `parseDirName()` in `lib/chapters.ts`.

**Decimal numbers insert a chapter without renumbering.** `Chapter 10.1 - ...` sorts between 10 and 11 (`parseFloat`), shows as "10.1", and gets the slug prefix `10-1-` (the dot becomes a dash). This keeps every existing slug stable. Current ones: `10.1` (Node.js internals, the full picture), `11.1` (how a request travels, HTTP methods & status codes), `11.2` (to-do API with plain Node.js, why Express). The same parsing lives in `lib/chapters.ts`, `scripts/generate-search-index.mjs` and `scripts/copy-chapter-images.mjs`: change all three together (`padNum()` pads only the whole-number part).

## Architecture

```
application/
├── app/
│   ├── layout.tsx              # Root layout: sidebar + header + children
│   ├── page.tsx                # Home: hero + season grids
│   ├── globals.css             # Tailwind base + .shiki styling + .author-link
│   ├── error.tsx               # Error boundary (client component)
│   ├── robots.ts               # robots.txt: allow all, plus an explicit group for named search/AI crawlers
│   ├── sitemap.ts              # Sitemap from getAllChapters()
│   ├── llms.txt/route.ts       # /llms.txt: chapter index for AI tools (static)
│   ├── md/[file]/route.ts      # /md/<slug>.md: each chapter as plain markdown (static)
│   ├── opengraph-image.tsx     # OG image (site-level)
│   └── chapters/[slug]/
│       ├── page.tsx            # Chapter page with TOC + nav + ReadingProgress
│       ├── loading.tsx         # Skeleton loading state
│       ├── not-found.tsx       # 404 for bad slugs
│       └── opengraph-image.tsx # Per-chapter OG image (1200×630, Node.js green)
├── components/
│   ├── sidebar.tsx             # Server wrapper — calls getSeasons()
│   ├── sidebar-client.tsx      # Client: collapsible nav, mobile overlay, completion checkmarks, progress bar, reset button
│   ├── header.tsx              # Sticky header with GitHub link + SearchTrigger + ShortcutsTrigger + ThemeToggle + attribution
│   ├── markdown-renderer.tsx   # Async RSC: Shiki dual-theme highlighted react-markdown + HeadingAnchor
│   ├── table-of-contents.tsx   # Client: sticky TOC with intersection observer, active heading, scroll % indicator
│   ├── chapter-nav.tsx         # Prev/Next chapter links with read time
│   ├── copy-button.tsx         # 'use client' — copy-to-clipboard for code blocks
│   ├── reading-progress.tsx    # 'use client' — amber scroll progress bar (chapter pages only)
│   ├── search-modal.tsx        # 'use client' — Fuse.js search modal (fetch + fuzzy search)
│   ├── search-trigger.tsx      # 'use client' — search icon button + `/` global shortcut
│   ├── bookmark-button.tsx     # 'use client' — bookmark toggle; also records last visited
│   ├── continue-reading.tsx    # 'use client' — sidebar continue reading / bookmark link
│   ├── theme-provider.tsx      # 'use client' — ThemeContext, localStorage sync, html.dark toggle
│   ├── theme-toggle.tsx        # 'use client' — Sun/Moon icon button in header
│   ├── preset-picker.tsx       # 'use client' — color preset menu (Classic / Paper / Dim)
│   ├── mermaid-diagram.tsx     # 'use client' — renders ```mermaid blocks, animated, theme-aware
│   ├── visual-diagram.tsx      # 'use client' — renders ```diagram blocks (JSON: layer stack / cycle ring)
│   ├── json-ld.tsx             # schema.org structured data <script>
│   ├── chapter-tabs.tsx        # 'use client' — ChapterTabs / TabPanel for <!-- tabs --> sections + shared active-tab store
│   ├── heading-anchor.tsx      # 'use client' — copy-link-to-section icon on headings
│   ├── complete-button.tsx     # 'use client' — "Mark Complete" toggle; shows season-complete celebration banner
│   ├── chapter-completion-badge.tsx  # 'use client' — amber checkmark on home page cards
│   ├── shortcuts-modal.tsx     # 'use client' — keyboard shortcuts reference modal
│   ├── shortcuts-trigger.tsx   # 'use client' — '?' key listener + Keyboard icon button
│   ├── chapter-shortcuts.tsx   # 'use client' — chapter-page-scoped 'b' key → bookmark
│   ├── print-button.tsx        # 'use client' — Printer icon button; calls window.print()
│   └── scroll-to-top.tsx       # 'use client' — floating ArrowUp button, appears after 300px scroll
├── hooks/
│   └── use-bookmark.ts         # useLastVisited, useBookmark, useContinueReading, useCompletedChapters hooks
├── lib/
│   ├── chapters.ts             # ALL content parsing — the core of the app (+ chapterSummary())
│   ├── site.ts                 # siteUrl, siteName, siteDescription
│   ├── ai-markdown.ts          # chapter → plain markdown with absolute links (for /md and llms.txt)
│   └── tabs.ts                 # Tab marker parsing (walkTabs, tabsToHtml) — shared by chapters.ts and the renderer
├── types/
│   └── chapter.ts              # Chapter, ChapterMeta, Season, TocHeading interfaces
├── scripts/
│   ├── copy-chapter-images.mjs    # Copies chapter images to public/chapter-images/
│   └── generate-search-index.mjs  # Writes public/search-index.json
└── public/
    ├── icon.svg                # Favicon
    ├── fonts/
    │   └── PlayfairDisplay.ttf # Font for OG image generation — do NOT delete
    ├── chapter-images/         # Copied chapter images (auto-generated — do not edit)
    └── search-index.json       # 38-entry search index (auto-generated — do not edit)
```

### Key exported functions from `lib/chapters.ts`

- `getAllChapters(): ChapterMeta[]` — flat list of all 38 chapters in order
- `getChapterBySlug(slug: string): Chapter | null` — full chapter with content + headings + readTime
- `getSeasons(): Season[]` — 3 seasons with nested chapter lists
- `dirNameToSlug(dirName: string): string` — exported; used by `generate-search-index.mjs`
- `getSearchIndex()` — flat list of `{ slug, title, number, seasonLabel }` (used by search index script)

### Slug format

Season 1 uses the zero-padded number as prefix directly:
- `01-introduction-to-nodejs`
- `02-js-on-the-server`
- `13-creating-a-database-mongodb`

Season 2 uses `s2-` prefix:
- `s2-01-microservices-vs-monolith-how-to-build-a-project`
- `s2-19-devtinder-ui-part-5`

Season 3 uses `s3-` prefix:
- `s3-01-lanching-an-aws-instance-and-deploying-frontend`

Before Dec 2026, a bug produced `s2-201-...` / `s3-301-...` (season digit repeated). `next.config.js` permanently redirects those old URLs, and `hooks/use-bookmark.ts` rewrites old slugs saved in localStorage. Keep both. `generate-search-index.mjs` builds slugs with its own copy of the prefix logic: keep it in sync with `dirNameToSlug()`.

## Data types

### `Chapter` interface (`types/chapter.ts`)
```ts
{
  slug: string
  dirName: string
  title: string
  number: string        // "01", "S2 01", "S3 01"
  season: 1 | 2 | 3
  seasonLabel: string   // "Season 1", "Season 2", "Season 3"
  content: string       // Full markdown content
  headings: TocHeading[]
  readTime: number      // Minutes to read, computed at build time (ceil(words/200))
}
```

### `ChapterMeta` type
`Omit<Chapter, 'content' | 'headings' | 'readTime'>` — used in sidebar and home page.

## Design system

- **Framework**: Tailwind CSS 3 with custom config in `tailwind.config.js`
- **Accent color**: `#E8A000` (amber) — sidebar active states, code block left borders, reading progress bar
- **Colors**: CSS-variable driven with three presets; see "Color presets" below
- **Fonts** (via `next/font/google`):
  - Heading: Playfair Display (`--font-heading`)
  - Body: Source Serif 4 (`--font-body`)
  - Mono: JetBrains Mono (`--font-mono`)
- **No border-radius, no box-shadow** — everything is sharp-cornered by design (set to `0` in Tailwind config)

## Dependencies (notable)

| Package | Purpose |
|---------|---------|
| `react-markdown` | Markdown → React rendering pipeline |
| `remark-gfm` | GitHub-flavored markdown (tables, strikethrough, etc.) |
| `rehype-slug` | Auto anchor IDs on headings |
| `rehype-raw` | Allows raw HTML output from Shiki to pass through react-markdown |
| `shiki` | Build-time syntax highlighting via `codeToHtml()` |
| `fuse.js` | Client-side fuzzy search in `SearchModal` |
| `lucide-react` | Icons (Github, Search, etc.) |

## Build scripts

```bash
# From application/ directory
npm run dev       # Start dev server at localhost:3000
npm run build     # Runs prebuild (images + search index) then Next.js build
npm start         # Serve production build
npm run lint      # Type-check (tsc --noEmit); Next 16 removed `next lint`
```

The `prebuild` script runs two scripts:
1. `node scripts/copy-chapter-images.mjs` — copies images from chapter dirs to `public/chapter-images/`
2. `node scripts/generate-search-index.mjs` — writes `public/search-index.json`

Both must run before the build.

## Syntax highlighting — how it works

`MarkdownRenderer` is an **async** React Server Component. Before rendering, it pre-processes the markdown string with `codeToHtml()` from Shiki (theme: `github-light`), replacing fenced code blocks with highlighted HTML wrapped in `<div data-shiki>`. The `rehype-raw` plugin allows this HTML to pass through the react-markdown pipeline. The `div` renderer in `components` detects `data-shiki` and wraps the output with the amber left border + `CopyButton`.

The `pre` renderer checks `className?.includes('shiki')` — if true, it passes through as a plain `<pre>` (the parent div renderer already handles the wrapper). This prevents double-wrapping.

The `.shiki` CSS class in `globals.css` overrides Shiki's default background with the `--c-code` theme variable.

Code block wrapper classes: `overflow-x-auto bg-code border border-border-light border-l-[3px] border-l-accent px-5 pb-5 pt-10 shiki-wrapper`

## Search — how it works

- At `prebuild`, `scripts/generate-search-index.mjs` writes `public/search-index.json` (38 entries).
- Each entry now includes `content` — stripped plain text of the chapter body — in addition to `slug`, `title`, `number`, and `seasonLabel`.
- `SearchTrigger` (in header) listens for the `/` key globally and manages open state.
- `SearchModal` fetches `/search-index.json` once on open, initialises Fuse.js, and searches as the user types.
- Fuse.js config: `ignoreLocation: true`, `includeMatches: true`, `threshold: 0.3`, weighted keys: `title 0.6 / content 0.3 / seasonLabel 0.1`.
- Results show a context snippet around the matched term, highlighted in amber.
- Keyboard: `↑`/`↓` to move, `Enter` to navigate, `Esc` to close.

## Callout blocks — how they work

Markdown supports GitHub-style callout syntax inside `MarkdownRenderer`:

```
> [!NOTE]
> This is a note.

> [!TIP]
> Helpful tip here.

> [!WARNING]
> Caution advised.

> [!IMPORTANT]
> Key information.

> [!CAUTION]
> Dangerous action.
```

`markdown-renderer.tsx` detects blockquotes whose first paragraph starts with `[!NOTE]`, `[!TIP]`, `[!WARNING]`, `[!IMPORTANT]`, or `[!CAUTION]` and renders them as styled callout boxes with a coloured left border, an icon, and a label. Each variant has its own color (e.g., blue for NOTE, green for TIP, amber for WARNING, purple for IMPORTANT, red for CAUTION).

## Bookmarks — how they work

`hooks/use-bookmark.ts` provides three hooks:
- `useLastVisited()` — reads/writes `nn_last_visited` in localStorage (slug of the last chapter page opened)
- `useBookmark()` — reads/writes `nn_bookmark` in localStorage (slug of the explicitly bookmarked chapter)
- `useContinueReading()` — derived hook combining both; used by `ContinueReading`

`BookmarkButton` (`components/bookmark-button.tsx`) is a `'use client'` component placed on each chapter page. It toggles the `nn_bookmark` key and also updates `nn_last_visited` on mount.

`ContinueReading` (`components/continue-reading.tsx`) is a `'use client'` component rendered in the sidebar. It reads both localStorage keys and shows a "Continue reading" link to `nn_last_visited` and/or a "Bookmarked" link to `nn_bookmark`.

localStorage key names for this app: `nn_last_visited`, `nn_bookmark`, `nn_completed`, `nn_theme`, `nn_preset`, `nn_sidebar`, `nn_tabs`.

## Dark mode — how it works

`tailwind.config.js` uses `darkMode: 'class'`. A blocking inline `<script>` in `<head>` (in `app/layout.tsx`) reads `nn_theme` from localStorage before any paint, adding `class="dark"` to `<html>` to prevent flash-of-incorrect-theme. `ThemeProvider` (`components/theme-provider.tsx`) manages state and exposes `useTheme()`. `ThemeToggle` (`components/theme-toggle.tsx`) is a Sun/Moon icon button in the header.

Shiki dual-render: Because `MarkdownRenderer` is an async RSC and cannot read client theme state, each code block is rendered twice — once with `github-light`, once with `github-dark` — wrapped in `.shiki-light` / `.shiki-dark` divs. CSS in `globals.css` shows only the correct one: `html.dark .shiki-light { display: none }` / `html.dark .shiki-dark { display: block }`.

## Color presets — how they work

All theme colors are CSS variables holding `R G B` channels (`--c-background`, `--c-foreground`, `--c-muted`, `--c-muted-foreground`, `--c-border`, `--c-border-light`, `--c-code`), defined in `app/globals.css`. `tailwind.config.js` maps the Tailwind colors (`background`, `foreground`, `muted`, `muted-foreground`, `border`, `border-light`, `code`) to them as `rgb(var(--c-x) / <alpha-value>)`, so opacity modifiers like `bg-foreground/40` still work.

Three presets: `classic` (default), `paper` (warm sepia), `dim` (cool slate). Each has a light block (`html[data-preset='x']`) and a dark block (`html.dark[data-preset='x']`). `ThemeProvider` stores the choice in `nn_preset` and sets `data-preset` on `<html>`; the blocking script in `layout.tsx` applies it before paint. `PresetPicker` (`components/preset-picker.tsx`) is the palette button in the header.

Rules for components:
- Use the semantic classes (`bg-background`, `text-foreground`, `border-border-light`...). Do NOT add hardcoded hex colors with `dark:` variants: the variables already switch for dark mode and presets.
- Structural lines (sidebar edge, cards, tables, h2 underline) use `border-border` in light mode and `dark:border-border-light` in dark mode.
- Callout colors in `markdown-renderer.tsx` use translucent tints (`bg-[#2563EB]/[0.07]`) so they work on every preset.

## Flow diagrams (Mermaid) — how they work

Chapter notes can contain ` ```mermaid ` code blocks (GitHub renders these natively too). `highlightCodeBlocks()` in `markdown-renderer.tsx` turns each one into `<div data-mermaid="...URI-encoded source...">` instead of a Shiki block, and the `div` renderer passes it to `MermaidDiagram` (`components/mermaid-diagram.tsx`, client component). It lazy-loads `mermaid`, themes it from the current CSS variables, and re-renders when `class` or `data-preset` on `<html>` changes. Edges animate (CSS in `globals.css`, `.mermaid-diagram.is-playing`) and each diagram has a Pause/Play button; animation is off under `prefers-reduced-motion`.

Each diagram should be followed directly by a walkthrough in this exact form (GitHub shows it as a collapsible section; the renderer removes it from the page and shows it in the diagram's full-screen viewer, one numbered item per step):

```
<details>
<summary><b>Walkthrough:</b> Short title of the diagram</summary>

1. **Step name.** Explanation...
2. ...

</details>
```

For sequence diagrams, refer to the numbered arrows ("Arrows 1–2: ..."), since `showSequenceNumbers` is on. On narrow screens (<768px) `MermaidDiagram` re-renders `flowchart LR` as `TD`, tightens sequence diagrams (narrower actors, wrapped messages, notes without hard `<br/>`), and never draws a diagram below 80% of its natural size inline: wide ones scroll sideways with a "Swipe sideways" hint. The full-screen viewer never goes below natural size and supports pinch-to-zoom, one-finger panning and ctrl/⌘ + wheel. Mermaid gets the real font family (not `var(--font-mono)`) and waits for `document.fonts.ready`, or labels overflow their boxes. Clicking a diagram opens `DiagramViewer` (inside `mermaid-diagram.tsx`): zoom buttons/`+`/`-`, step navigation with Prev/Next/arrow keys, `Esc` to close. The SVG is sized in pixels so text stays readable (fit to screen, but at least ~1.5x natural size when the width allows).

## Chapter writing conventions

The chapter READMEs are written for **freshers**: every new term is defined, each concept goes what → analogy → small runnable code → output → common mistake. Corrections to the original lectures are part of the main text (never "Correction:" side notes). Every chapter follows the same skeleton: title + one-line summary → `> [!NOTE]` "In this chapter you'll learn" + "Before you start" → sections → Common mistakes → Key takeaways → Interview questions → What's next.

- **Cross-chapter links** are relative GitHub paths, e.g. `[Chapter 09: libuv & event loop](../Chapter%2009%20-%20libuv%20%26%20event%20loop/README.md#anchor)`. They work on GitHub, and `resolveChapterHref()` in `markdown-renderer.tsx` maps them to `/chapters/<slug>` on the site (also inside diagram walkthroughs). Never put such links inside code blocks.
- **Interview questions** are `<details>` blocks: `<summary><b>Q1.</b> question?</summary>`, a blank line, the markdown answer, a blank line, `</details>`. Markdown is **not** parsed inside `<summary>`: write inline code as `<code>...</code>` and escape `<`/`>` as `&lt;`/`&gt;`. A raw `` `<Outlet />` `` there becomes a real (broken) HTML tag. Never put a `<details>` directly after a mermaid fence unless it's that diagram's walkthrough.
- Facts that depend on library versions were verified against current releases (Express 5, Mongoose 9, Node 22, Tailwind 4 + DaisyUI 5, React Router 7). Notable ones the notes rely on: Mongoose 9 `pre` hooks receive no `next` (throw to reject); `useNewUrlParser`/`useUnifiedTopology` make Mongoose 9 `connect()` fail; Express 5 rejects `+ ? ( )` in string paths; ending an `http` response twice crashes the server on Node 22. Re-checked Dec 2026 on Node 20/22/24/26: since Node 26.14, ES Modules without top-level `await` are evaluated synchronously, so the top-level `nextTick`-vs-Promise order matches CommonJS (Chapter 09 explains both); Node moves to one major release a year from Node 27 (Chapters 01, 03); Express is 5.3.

## Tabbed sections — how they work

A chapter README can show alternative versions of a section as tabs (Chapter 04 uses this: **ES Modules (recommended)** / **CommonJS** / **Compare & mix**). Markers are HTML comments, each on its own line at column 0:

```
<!-- tabs -->
<!-- tab: ES Modules (recommended) -->
...markdown...
<!-- tab: CommonJS -->
...markdown...
<!-- /tabs -->
```

GitHub hides the comments and shows the tabs one after another, so start each tab with its own `##` heading to keep the GitHub view readable. On the site:

- `tabsToHtml()` (`lib/tabs.ts`) turns the markers into `<div data-tabs>` / `<div data-tab-panel="group:index">` wrappers before Shiki runs; the `div` renderer in `markdown-renderer.tsx` maps them to `ChapterTabs` / `TabPanel`. Everything stays one react-markdown pass, so `rehype-slug` ids still match `extractHeadings()`.
- `extractHeadings()` uses `walkTabs()` to tag each heading with `tab: { group, index }`; `TableOfContents` lists only headings of open tabs (via `useActiveTabs()` from `chapter-tabs.tsx`).
- A `#hash` pointing into a hidden tab opens that tab and scrolls to it (on load and on `hashchange`), so cross-chapter links into any tab work.
- The picked tab label is saved in `nn_tabs`; any tab group with a tab of that label opens on it.
- The tab bar is sticky under the header (`--header-h` is measured from `<header>`); print shows all tabs.
- Heading text should differ between tabs (e.g. "Common mistakes with ES Modules" / "Common mistakes with CommonJS") so anchors stay readable.

## Collapsible sidebar — how it works

`html.sidebar-collapsed` (set before paint from `localStorage.nn_sidebar === 'collapsed'` by the script in `app/layout.tsx`) shrinks the desktop sidebar to a 52px rail (`.sidebar-rail`), widens `.chapter-container` to `max-w-[84rem]`, and bumps `.chapter-article` text to 17px (excluding Mermaid labels). `SidebarClient` toggles the class and the `[` key shortcut. CSS lives in `app/globals.css`.

Gotchas when writing diagrams in chapter notes:
- Code fences must start at column 0 (` ```lang `, not ` ```lang` indented). The renderer's fence regex is line-anchored, and one indented fence misaligns every block after it and swallows diagrams.
- In `sequenceDiagram` messages, `;` ends a statement; use `,` instead.
- Use `#lt;` / `#gt;` for angle brackets in labels; raw `<tag>` text is stripped as HTML.
- Put callouts and code blocks at the top level, not inside `>` blockquotes, or Shiki won't highlight them.

## Heading anchor links — how they work

`HeadingAnchor` (`components/heading-anchor.tsx`) is a `'use client'` component rendered inside h2/h3/h4 elements in `MarkdownRenderer`. `rehype-slug` adds `id` attributes to headings; these are forwarded as props. The anchor icon (`<Link2>`) is hidden by default and revealed on heading hover via Tailwind `group` + `group-hover:opacity-60`. Clicking it copies the full URL (origin + path + `#id`) to clipboard and pushes the hash into browser history.

## Chapter completion tracking — how it works

`hooks/use-bookmark.ts` exports `useCompletedChapters()`:
- Reads/writes `nn_completed` in localStorage — a JSON array of completed slugs.
- Returns `{ completed, isCompleted(slug), toggle(slug), reset() }`.
- `reset()` removes `nn_completed` from localStorage and clears state.

`CompleteButton` (`components/complete-button.tsx`) — `'use client'` button on each chapter page. Receives `slug`, `seasonLabel`, and `allSlugsInSeason: string[]` props. After marking complete, checks if all slugs in the season are now done → shows a 4s auto-dismiss celebration banner (`"Season X complete!"`) using a `fixed bottom-20 right-6` toast.

`ChapterCompletionBadge` (`components/chapter-completion-badge.tsx`) — `'use client'` component on home page chapter cards. Renders an amber `bg-accent` checkmark overlay (`absolute top-2 right-2`) when the chapter is completed.

`SidebarClient` reads `isCompleted()` per chapter to show `<Check>` icons. When `completedCount > 0`, shows a progress bar with an `X / <total>` counter and a `"Reset progress"` button above `ContinueReading`.

## Read time on chapter nav — how it works

`ChapterMeta` now includes `readTime` (previously omitted via `Omit<Chapter, 'content' | 'headings' | 'readTime'>`). `getAllChapters()` in `lib/chapters.ts` reads each chapter's README.md and calls `computeReadTime()` to populate `readTime` in the meta. `ChapterNav` receives `prev` and `next` as `ChapterMeta` and renders `Previous · X min` / `Next · X min` labels.

## TOC scroll percentage — how it works

`TableOfContents` has a `scrollPct` state updated by a passive `scroll` listener: `Math.round((window.scrollY / (document.body.scrollHeight - window.innerHeight)) * 100)`. Displayed as `{scrollPct}%` in muted mono to the right of "On this page". The border below the heading acts as a mini progress bar — a `.bg-accent` div slides to `width: scrollPct%`.

## Print / Save as PDF — how it works

`PrintButton` (`components/print-button.tsx`) — `'use client'` button that calls `window.print()`. Rendered on chapter pages alongside BookmarkButton and CompleteButton. Only shown on `md:` and above (`hidden md:flex`). Has `no-print` class so it hides itself during printing.

`@media print` CSS in `globals.css` hides `aside`, `header`, `nav`, `[role="progressbar"]`, and `.no-print` elements. Forces `background: white; color: black` on body, expands `article` to full width, forces `shiki-light` theme, and adds `page-break-*` rules.

## Scroll-to-top button — how it works

`ScrollToTop` (`components/scroll-to-top.tsx`) — `'use client'` component rendered on chapter pages. A passive `scroll` listener shows the button when `window.scrollY > 300`. Positioned `fixed bottom-6 right-6 z-40`. Clicking calls `window.scrollTo({ top: 0, behavior: 'smooth' })`. Has `no-print` class. Uses `ArrowUp` lucide icon, sharp-cornered matching the design system.

## Keyboard shortcuts — how they work

`ShortcutsTrigger` (`components/shortcuts-trigger.tsx`) — `'use client'`. Global `keydown` listener for `e.key === '?'` (toggling the modal). Renders a `<Keyboard>` icon button in the header.

`ShortcutsModal` (`components/shortcuts-modal.tsx`) — `'use client'`. Full-screen overlay listing all keyboard shortcuts. Styled identically to `SearchModal`. Closes on `Esc` or backdrop click.

`ChapterShortcuts` (`components/chapter-shortcuts.tsx`) — `'use client'`, renders `null`. Placed only on chapter pages. Listens for `e.key === 'b'` to toggle bookmark. Unmounts on navigation so it never fires on non-chapter pages.

## Per-chapter OG images — how they work

`app/chapters/[slug]/opengraph-image.tsx` generates a unique 1200×630 OG image for every chapter at build time using Next.js's `ImageResponse` API.

- It calls `generateStaticParams` (re-exported from `page.tsx`) so Next.js knows which slugs to pre-render.
- The design features the chapter title in Playfair Display, a ghost chapter number watermark, and the Node.js green accent color.
- The font is loaded from `public/fonts/PlayfairDisplay.ttf` at runtime — **do not delete this file** or OG image generation will fail.

## Mobile layout

- Hamburger button: `fixed top-3 left-4 z-50 md:hidden` — vertically aligned with header `py-3`
- Header main row: `pl-14 pr-6 md:px-12 py-3` — `pl-14` clears the hamburger on mobile
- Header attribution: `hidden sm:block` in main row (desktop); `sm:hidden` second row below buttons (mobile)
- GitHub button: icon-only on mobile (label `hidden sm:inline`); no star count, removed on purpose
- Mobile drawer: `fixed inset-0 z-50`, panel `w-72`, backdrop closes on click

## TOC duplicate heading dedup

`extractHeadings()` in `lib/chapters.ts` uses a `slugCount: Map<string, number>` to deduplicate slugs. First occurrence keeps the base slug (e.g., `example`), subsequent ones get `-1`, `-2` suffix (e.g., `example-1`). This matches `rehype-slug`'s behavior so TOC links point to the correct anchors.

## UI patterns

- **Sidebar active item**: `border-l-4 border-accent` (inactive hover uses `border-l-2`)
- **Sidebar logo**: `group-hover:opacity-70 transition-opacity` — clearly interactive link to home
- **Chapter page metadata**: stacked `flex-col gap-0.5` — season label in `text-accent` (xs mono uppercase), read time below in `text-muted-foreground`
- **Chapter nav**: Next link is inverted (`bg-foreground text-background`) by default as the primary action; mobile layout uses `flex-col-reverse` so Next appears first
- **Home page**: tighter padding (`py-10 md:py-16`), season sections have `pl-4 border-l-4 border-accent` left accent border, chapter cards contain a ghost number watermark (`text-5xl text-foreground/5`)
- **Season sections**: `mb-14` gap between seasons

## Sister app

This app is a port of `Namaste-JavaScript/application/`. When making structural changes, check how the JS app handles the same problem. Key difference: the JS app has a Concepts section and uses a different slug prefix (`s1-ep01-`) — this app uses bare padded numbers for Season 1.

## SEO and AI access — how it works

AI assistants and search engines must be able to read every chapter (Gemini once refused the site with `GOOGLE_EXTENDED_OPT_OUT`).

- `robots.ts` allows everything for `*` **and** lists named crawlers (Googlebot, Google-Extended, GPTBot, ClaudeBot, PerplexityBot, ...) with an explicit `Allow: /`. Never add a `Disallow` or drop Google-Extended.
- The root layout sets `robots` (index, follow, `max-snippet: -1`, large image previews) and a site description from `lib/site.ts`.
- Each chapter page: description = `chapterSummary()` (the README's first paragraph after the H1, about 160 chars), canonical `/chapters/<slug>`, `og:type` article with the chapter's own `og:url`, a `<link rel="alternate" type="text/markdown">` to `/md/<slug>.md`, and JSON-LD (`TechArticle` + `BreadcrumbList`). The home page has canonical `/` and JSON-LD (`WebSite` + `ItemList` of chapters).
- `/llms.txt` and `/md/<slug>.md` are static route handlers (`dynamic = 'force-static'`, `generateStaticParams`). In the markdown, chapter links become absolute site URLs, images point to `/chapter-images/`, and other relative files (e.g. `./Code/server.js`) point to the GitHub repo (`lib/ai-markdown.ts`).
- So the first paragraph of every chapter README is its search/AI description: keep it a plain one- or two-sentence summary.
- Things outside the code that can still block crawlers: Vercel Firewall / Bot Protection rules (dashboard), and Google's cached robots.txt (Search Console → robots.txt report can re-fetch it).

## Hand-laid-out diagrams (```diagram) — how they work

For key diagrams, a ` ```diagram ` fence holds JSON instead of Mermaid. `highlightCodeBlocks()` parses it at build time (invalid JSON fails the build) and `VisualDiagram` (`components/visual-diagram.tsx`) renders it: short labels, a colour and icon per layer, a detail panel on click, and "Step through". Two types exist: `"type": "layers"` (layer stack with item chips, optional `side` group and `up` return arrow) and `"type": "cycle"` (phases on a ring with a hub). Colours: blue, green, amber, cyan, purple, slate, rose. Icons are the keys of `ICONS` in the component (lucide). `link.href` may be a GitHub-style `../Chapter...` path. Chapter 10.1 has examples of both. Use these for signature diagrams; keep Mermaid for everyday flows, with node labels of 1–3 words.

## Do not

- Do NOT move content into `application/` — it must stay sourced from the parent repo
- Do NOT add ISR (`revalidate`, `fetch` with `next.revalidate`) or request-time rendering for anything that reads chapter content. On Vercel the notes exist only at build time; a runtime re-render finds 0 chapters and serves an empty site / 404s. Every route must stay static (`○`/`●` in the build output, no `ƒ`, no Revalidate column).
- Do NOT add a database or CMS — all content is static and parsed at build time
- Do NOT add rounded corners or box shadows — the design is intentionally sharp
- Do NOT change the slug format — slugs are stable URLs; changing them breaks bookmarks
- Do NOT add `Co-Authored-By: Claude` to commits in this repo
- Do NOT block crawlers: no `Disallow` in `robots.ts`, no `noindex`, and keep Google-Extended allowed (Gemini needs it)
- Do NOT credit or link the author of the original notes repo in the site or README; only the MIT copyright line in `LICENSE` stays, because the license requires it
- Do NOT use `@shikijs/rehype` as a rehype plugin in the `react-markdown` pipeline — it is async and will crash with `` `runSync` finished async ``. Use Shiki's `codeToHtml()` directly to pre-process the markdown string before rendering
- Do NOT edit `public/search-index.json` or `public/chapter-images/` manually — both are auto-generated at prebuild; `search-index.json` now includes a `content` field
- Do NOT delete `public/fonts/PlayfairDisplay.ttf` — it is required for per-chapter OG image generation at runtime
- Do NOT omit `readTime` from `ChapterMeta` — it is now included (type changed from `Omit<Chapter, 'content'|'headings'|'readTime'>` to `Omit<Chapter, 'content'|'headings'>`) and populated in `getAllChapters()`
- Do NOT pass `<CompleteButton>` without `seasonLabel` and `allSlugsInSeason` props — they are required for the season-complete celebration banner
