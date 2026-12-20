import { describe, expect, test } from 'bun:test'
import type { Database, ModuleRuntime } from '@brawltome/foundation'
import { listPublicApiSections } from '@brawltome/foundation'
import { silentLogger } from '@brawltome/foundation/testing'
import { createTelemetry } from '@brawltome/telemetry'
import { Hono } from 'hono'
import { apiModules } from '../src/modules'
import { createOrpcRoutes } from '../src/orpc/mount'
import { createOrpcRouter } from '../src/orpc/router'

// building the procedures only hands the database to them; the reference calls no handler
const runtime: ModuleRuntime = {
  database: {} as Database,
  logger: silentLogger,
  admitApiClient: async () => ({ outcome: 'admitted' }),
}

type PublicDocument = {
  info: { description: string }
  paths: Record<string, unknown>
  tags: Array<{ name: string; 'x-displayName': string }>
  components: { securitySchemes: Record<string, unknown> }
}

type UploadDocument = {
  paths: Record<
    string,
    { post: { requestBody: { content: Record<string, unknown> }; responses: Record<string, { description: string }> } }
  >
}

function createApp(): Hono {
  const router = createOrpcRouter(apiModules, runtime, {})
  const telemetry = createTelemetry({ service: 'api', drainIntervalMs: 0 })
  const app = new Hono()

  app.route(
    '/',
    createOrpcRoutes({
      telemetry,
      internalSecret: undefined,
      router,
      publicSections: listPublicApiSections(apiModules),
    }),
  )

  return app
}

describe('public API reference', () => {
  test('lists only the procedures of public sections', async () => {
    const response = await createApp().fetch(new Request('http://api.test/docs/openapi.json'))
    const document = (await response.json()) as PublicDocument

    expect(response.status).toBe(200)

    expect(Object.keys(document.paths).sort()).toEqual([
      '/replay-api/parses',
      '/replay-api/parses/{id}',
      '/replay-api/parses/{id}/art',
      '/replay-api/parses/{id}/data',
      '/replay-api/parses/{id}/timeline',
    ])

    expect(document.tags.map((tag) => [tag.name, tag['x-displayName']])).toEqual([['replay-api', 'Replay API']])
    expect(Object.keys(document.components.securitySchemes)).toEqual(['apiKey'])
    expect(document.info.description).toContain('Authorization: Bearer')
    expect(document.info.description).toContain('@brawltome/replay-viewer')
    expect(document.info.description).toContain('### Quick start')
  })

  test('reads well: form upload, no safe-integer bounds, error codes as descriptions', async () => {
    const response = await createApp().fetch(new Request('http://api.test/docs/openapi.json'))
    const text = await response.text()
    const upload = (JSON.parse(text) as UploadDocument).paths['/replay-api/parses'].post

    expect(text).not.toContain(String(Number.MAX_SAFE_INTEGER))
    expect(Object.keys(upload.requestBody.content)).toEqual(['multipart/form-data'])
    expect(upload.responses['429']?.description).toBe('RATE_LIMITED, DAILY_LIMIT, TOO_MANY_PENDING')
  })

  test('serves the page with the pinned script', async () => {
    const response = await createApp().fetch(new Request('http://api.test/docs'))
    const page = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/html')
    expect(page).toContain('@scalar/api-reference@1.89.0')
    expect(page).toContain('integrity="sha384-')
    expect(page).toContain('"url":"/docs/openapi.json"')
    // a reader without scripts still finds the document
    expect(page).toContain('<noscript>')
    expect(page).toContain('<a href="/docs/openapi.json">')
  })
})
