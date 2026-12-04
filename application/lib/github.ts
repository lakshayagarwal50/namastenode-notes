export async function getGitHubStars(): Promise<number | null> {
  try {
    const res = await fetch(
      'https://api.github.com/repos/akshadjaiswal/Namaste-Nodejs',
      // Build time only. Revalidating would re-render pages on Vercel's
      // servers, where the chapter notes (outside application/) don't exist,
      // and every page would come back empty or 404.
      { cache: 'force-cache' }
    )
    if (!res.ok) return null
    const data = await res.json()
    return data.stargazers_count ?? null
  } catch {
    return null
  }
}
