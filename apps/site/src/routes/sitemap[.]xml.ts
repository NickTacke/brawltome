import { createFileRoute } from '@tanstack/react-router'
import { serveSitemap } from '../server/sitemap'

export const Route = createFileRoute('/sitemap.xml')({
  server: { handlers: { GET: () => serveSitemap() } },
})
