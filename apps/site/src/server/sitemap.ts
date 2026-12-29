import { siteOrigin } from '../site-origin'

// only pages with their own content, the coming soon placeholders and the sign-in page stay out
const listedPaths = ['/', '/leaderboard', '/leaderboard/guilds', '/queue', '/stats', '/matches', '/learn', '/app']

export function sitemapXml(): string {
  const entries = listedPaths.map((path) => `  <url><loc>${siteOrigin}${path}</loc></url>`)

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n')
}

export function serveSitemap(): Response {
  const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }

  return new Response(sitemapXml(), { headers })
}
