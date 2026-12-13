// The site's public URL, for metadata, sitemap and robots.txt.
// NEXT_PUBLIC_SITE_URL wins if set; on Vercel, the project's production
// domain (custom domain if one is set) is used automatically.
export const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'http://localhost:3000')

export const siteName = 'Namaste Node.js'

export const siteDescription =
  'Beginner-friendly Node.js notes, 38 chapters: how Node.js works inside (V8, libuv, the event loop), HTTP, Express 5, MongoDB and Mongoose, authentication, and deployment.'
