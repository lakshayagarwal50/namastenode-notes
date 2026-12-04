/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  // The parent repo has its own package-lock.json; pin the root to this app
  // so Next doesn't warn about (or pick) the wrong workspace root.
  // Season 2/3 slugs used to carry the season digit twice (s2-201-...);
  // keep those old URLs working.
  async redirects() {
    return [2, 3].map((n) => ({
      source: `/chapters/s${n}-${n}:num(\\d{2})-:rest(.+)`,
      destination: `/chapters/s${n}-:num-:rest`,
      permanent: true,
    }))
  },
  turbopack: {
    root: __dirname,
  },
}

module.exports = nextConfig
