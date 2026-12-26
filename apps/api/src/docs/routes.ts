import { Hono } from 'hono'
import { isOpenApiDocument } from './openapi'
import { renderDocsPages } from './pages'
import { fontPaths, logoPath, movedPages, referenceIndexPath, tabIconPath } from './paths'
import { loadPlayerScript } from './player/bundle'
import { exampleReplayPath } from './player/element'
import type { ReadArt } from './player/example-replay'
import { createExampleReplayLoader } from './player/example-replay'
import { stills } from './stills'

// the site's own logo, scaled down, its tab icon and typeface and the viewer's stills, served here so the pages load
// nothing from another host
const assets = [
  { path: logoPath, file: 'logo.png', type: 'image/png' },
  { path: tabIconPath, file: 'favicon.ico', type: 'image/x-icon' },
  { path: fontPaths.latin, file: 'golos-text-latin.woff2', type: 'font/woff2' },
  { path: fontPaths.latinExtended, file: 'golos-text-latin-ext.woff2', type: 'font/woff2' },
  ...stills.map(({ name, path }) => ({ path, file: `stills/${name}.webp`, type: 'image/webp' })),
]

// the pages follow from the code, so they're rendered once, on first use; a failure isn't kept
export function createDocsRoutes(options: {
  readDocument: () => Promise<unknown>
  baseUrl: string
  readArt: ReadArt
}): Hono {
  const routes = new Hono()
  const loadExampleReplay = createExampleReplayLoader(options.readArt)
  let docsPages: Promise<ReadonlyMap<string, string>> | undefined

  function readPages(): Promise<ReadonlyMap<string, string>> {
    docsPages ??= options
      .readDocument()
      .then((document) => {
        if (!isOpenApiDocument(document)) {
          throw new Error('render the docs: the OpenAPI document has no info or paths')
        }

        return renderDocsPages(document, options.baseUrl)
      })
      .catch((error: unknown) => {
        docsPages = undefined
        throw error
      })

    return docsPages
  }

  for (const asset of assets) {
    const file = new URL(`./assets/${asset.file}`, import.meta.url)
    const headers = { 'content-type': asset.type, 'cache-control': 'public, max-age=86400' }

    routes.get(asset.path, () => new Response(Bun.file(file), { headers }))
  }

  routes.get('/docs/player/:file', async (c, next) => {
    const script = await loadPlayerScript()

    if (c.req.path !== script.path) {
      return next()
    }

    return c.body(script.code, 200, {
      'content-type': 'text/javascript; charset=utf-8',
      'cache-control': 'public, max-age=31536000, immutable',
    })
  })

  routes.get(exampleReplayPath, async (c) =>
    c.body(await loadExampleReplay(), 200, {
      'content-type': 'application/json',
      'content-encoding': 'gzip',
      // short, as the script's moments are steps of this very match
      'cache-control': 'public, max-age=300',
    }),
  )

  routes.get(referenceIndexPath, (c) => c.redirect('/docs#api-areas'))

  for (const { from, to } of movedPages) {
    routes.get(from, (c) => c.redirect(to, 301))
  }

  routes.on('GET', ['/docs', '/docs/*'], async (c, next) => {
    const html = (await readPages()).get(c.req.path)

    if (html === undefined) {
      return next()
    }

    return c.html(html)
  })

  return routes
}
