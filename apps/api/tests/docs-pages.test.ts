import { describe, expect, test } from 'bun:test'
import { pageSlugs } from '../src/docs/pages'
import type { OpenApiDocument } from '../src/docs/reference'
import { clientCalls, listEndpoints } from '../src/docs/reference'
import { createPublicApiApp } from './fixtures/public-api-app'

const app = createPublicApiApp()

async function fetchPage(path: string): Promise<{ status: number; type: string | null; html: string }> {
  const response = await app.fetch(new Request(`http://api.test${path}`))

  return { status: response.status, type: response.headers.get('content-type'), html: await response.text() }
}

async function fetchDocument(): Promise<OpenApiDocument> {
  const response = await app.fetch(new Request('http://api.test/docs/openapi.json'))

  return (await response.json()) as OpenApiDocument
}

describe('docs pages', () => {
  test('serves every page as HTML', async () => {
    for (const slug of pageSlugs) {
      const page = await fetchPage(slug === '' ? '/docs' : `/docs/${slug}`)

      expect(page.status).toBe(200)
      expect(page.type).toContain('text/html')
    }
  })

  test('loads nothing from another host', async () => {
    for (const slug of pageSlugs) {
      const { html } = await fetchPage(slug === '' ? '/docs' : `/docs/${slug}`)

      expect(html).not.toMatch(/<script[^>]+src=/)
      expect(html).not.toMatch(/<link[^>]+href="https?:/)
    }
  })

  test('starts with the guide and links to every page', async () => {
    const { html } = await fetchPage('/docs')

    expect(html).toContain('Play a replay on your page')
    expect(html).toContain('href="/docs/api-client"')
    expect(html).toContain('href="/docs/replay-viewer"')
    expect(html).toContain('href="/docs/replay-core"')
    expect(html).toContain('href="/docs/reference"')
  })

  test('shows the package READMEs, with their npm links pointing here', async () => {
    const { html } = await fetchPage('/docs/replay-viewer')

    expect(html).toContain('ReplayViewer')
    expect(html).toContain('href="/docs/api-client"')
    expect(html).not.toContain('## License')
  })

  test('lists every public endpoint and its error codes in the reference', async () => {
    const { html } = await fetchPage('/docs/reference')

    for (const path of Object.keys((await fetchDocument()).paths)) {
      expect(html).toContain(path)
    }

    for (const code of ['NOT_A_REPLAY', 'DAILY_LIMIT', 'NOT_FOUND', 'NO_TIMELINE']) {
      expect(html).toContain(code)
    }
  })

  test('shows error messages as text, with the data they carry', async () => {
    const { html } = await fetchPage('/docs/reference')

    expect(html).toContain('Authorization: Bearer &lt;key&gt;')
    expect(html).toContain('Has <code>retryAfterSeconds</code>')
  })

  test('names each kind of event instead of numbering them', async () => {
    const { html } = await fetchPage('/docs/reference')

    expect(html).toContain('type: &quot;dash&quot; | &quot;respawn&quot;')
    expect(html).not.toContain('variant 1')
  })

  test('has an api-client example for every public operation', async () => {
    const operationIds = listEndpoints(await fetchDocument()).map((endpoint) => endpoint.operation.operationId)

    expect(operationIds.sort()).toEqual(Object.keys(clientCalls).sort())
  })

  test('answers an unknown page with 404', async () => {
    const page = await fetchPage('/docs/scalar')

    expect(page.status).toBe(404)
  })
})
