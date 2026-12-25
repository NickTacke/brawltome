import { Hono } from 'hono'
import { readClientIp } from '../client-ip'
import type { RefreshEventStreams } from '../refresh-event-streams'

const brawlhallaIdPattern = /^[1-9][0-9]{0,15}$/

export function createRefreshEventRoutes(streams: Pick<RefreshEventStreams, 'open'>): Hono {
  const routes = new Hono()

  routes.get('/player/:brawlhallaId/refresh', async (context) => {
    const raw = context.req.param('brawlhallaId')
    const brawlhallaId = Number(raw)

    if (!brawlhallaIdPattern.test(raw) || !Number.isSafeInteger(brawlhallaId)) {
      return context.json({ error: 'invalid_brawlhalla_id' }, 400)
    }

    return streams.open({
      brawlhallaId,
      clientIp: readClientIp(context.req.raw.headers),
      signal: context.req.raw.signal,
    })
  })

  return routes
}
