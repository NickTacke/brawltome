import { gunzipSync } from 'node:zlib'
import { acceptsGzip } from '@brawltome/replay-api'
import type { MatchArt } from '@brawltome/replays'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { cors } from 'hono/cors'

// the files of a match's art pack, open to any site that plays the match. a file other matches share is a redirect to
// the art host. mounted ahead of the api's own cors rules, which name our origins only

// the address names the export attempt, so what it holds never changes
const FOREVER = 'public, max-age=31536000, immutable'
// short enough to move the art host
const ONE_DAY = 'public, max-age=86400'

export function createMatchArtRoutes(deps: { matchArt: MatchArt; artBaseUrl: string }): Hono {
  const app = new Hono()

  app.use(cors({ origin: '*' }))

  app.get('/:matchId/:attempt/:path{.+}', async (c) => {
    const { matchId, attempt, path } = c.req.param()
    const file = await deps.matchArt.read(matchId, attempt, path)

    if (file.status === 'not-found') {
      c.header('cache-control', 'no-store')

      return c.body(null, 404)
    }

    if (file.status === 'shared') {
      c.header('cache-control', ONE_DAY)

      return c.redirect(`${deps.artBaseUrl}/${path}`, 308)
    }

    return packedAnswer(c, file)
  })

  return app
}

function packedAnswer(c: Context, file: { gzipped: Uint8Array; contentType: string }): Response {
  c.header('cache-control', FOREVER)
  c.header('content-type', file.contentType)
  c.header('vary', 'accept-encoding')

  if (!acceptsGzip(c.req.header('accept-encoding'))) {
    return c.body(new Uint8Array(gunzipSync(file.gzipped)))
  }

  c.header('content-encoding', 'gzip')

  return c.body(new Uint8Array(file.gzipped))
}
