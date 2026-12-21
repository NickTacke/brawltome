import { Hono } from 'hono'
import { isOpenApiDocument } from './openapi'
import type { DocsPages } from './pages'
import { renderDocsPages } from './pages'
import { logoPath, referenceIndexPath } from './paths'

// the site's own logo, scaled down and served here, so the pages load nothing from another host
const logoFile = new URL('./assets/logo.png', import.meta.url)

// the pages follow from the code, so they're rendered once, on first use; a failure isn't kept
export function createDocsRoutes(options: { readDocument: () => Promise<unknown>; baseUrl: string }): Hono {
  const routes = new Hono()
  let docsPages: Promise<DocsPages> | undefined

  function readPages(): Promise<DocsPages> {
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

  routes.get(logoPath, () => {
    const headers = { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' }

    return new Response(Bun.file(logoFile), { headers })
  })

  routes.get(referenceIndexPath, async (c) => c.redirect((await readPages()).referenceTarget))

  routes.on('GET', ['/docs', '/docs/*'], async (c, next) => {
    const html = (await readPages()).htmlByPath.get(c.req.path)

    if (html === undefined) {
      return next()
    }

    return c.html(html)
  })

  return routes
}
