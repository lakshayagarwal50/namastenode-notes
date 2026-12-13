import { siteUrl } from '@/lib/site'
import type { MetadataRoute } from 'next'

// Crawlers and AI assistants named explicitly. "*" already allows them, but
// some tools (Gemini checks the Google-Extended token) look for their own
// group, so every one of them gets an explicit "Allow: /".
const namedBots = [
  // search engines
  'Googlebot',
  'Googlebot-Image',
  'Bingbot',
  'Applebot',
  'DuckDuckBot',
  'YandexBot',
  // Google: Gemini / AI training and grounding, other Google fetchers
  'Google-Extended',
  'GoogleOther',
  // OpenAI
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  // Anthropic
  'ClaudeBot',
  'Claude-User',
  'Claude-SearchBot',
  'anthropic-ai',
  // Perplexity
  'PerplexityBot',
  'Perplexity-User',
  // others
  'Applebot-Extended',
  'Meta-ExternalAgent',
  'Amazonbot',
  'DuckAssistBot',
  'MistralAI-User',
  'cohere-ai',
  'YouBot',
  'FacebookBot',
  'CCBot',
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/' },
      { userAgent: namedBots, allow: '/' },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
