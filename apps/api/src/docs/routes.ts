import { Hono } from 'hono'
import type { DocsPages } from './pages'
import { isPageSlug, renderDocsPages } from './pages'
import { isOpenApiDocument } from './reference'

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

  routes.get('/docs', async (c) => c.html((await readPages())['']))

  routes.get('/docs/:slug', async (c, next) => {
    const slug = c.req.param('slug')

    if (!isPageSlug(slug) || slug === '') {
      return next()
    }

    return c.html((await readPages())[slug])
  })

  return routes
}
