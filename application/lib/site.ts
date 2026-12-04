// The site's public URL, for metadata, sitemap and robots.txt.
// NEXT_PUBLIC_SITE_URL wins if set; on Vercel, the project's production
// domain (custom domain if one is set) is used automatically.
export const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'http://localhost:3000')
