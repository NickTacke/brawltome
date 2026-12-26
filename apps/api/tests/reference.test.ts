import { describe, expect, test } from 'bun:test'
import { createPublicApiApp } from './fixtures/public-api-app'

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

type KeyedDocument = { paths: Record<string, Record<string, { operationId: string; security?: unknown }>> }

describe('public API reference', () => {
  test('lists only the procedures of public sections', async () => {
    const response = await createPublicApiApp().fetch(new Request('http://api.test/docs/openapi.json'))
    const document = (await response.json()) as PublicDocument

    expect(response.status).toBe(200)

    expect(Object.keys(document.paths).sort()).toEqual([
      '/guilds',
      '/guilds/{id}',
      '/ladders/{mode}',
      '/legends/{legend}/players',
      '/players',
      '/players/search',
      '/players/{id}',
      '/players/{id}/history',
      '/players/{id}/legend-places',
      '/replays',
      '/replays/{id}',
      '/replays/{id}/art',
      '/replays/{id}/data',
      '/replays/{id}/timeline',
    ])

    expect(document.tags.map((tag) => [tag.name, tag['x-displayName']])).toEqual([
      ['players', 'Players'],
      ['guilds', 'Guilds'],
      ['legends', 'Legends'],
      ['replays', 'Replays'],
    ])

    expect(Object.keys(document.components.securitySchemes)).toEqual(['apiKey'])
    expect(document.info.description).toContain('Authorization: Bearer')
    expect(document.info.description).toContain('## Errors')
  })

  test('has only endpoints that take a key', async () => {
    const response = await createPublicApiApp().fetch(new Request('http://api.test/docs/openapi.json'))
    const document = (await response.json()) as KeyedDocument
    const operations = Object.values(document.paths).flatMap((methods) => Object.values(methods))
    const others = operations.filter(({ security }) => !Bun.deepEquals(security, [{ apiKey: [] }]))

    expect(operations.length).toBeGreaterThan(0)
    expect(others.map(({ operationId }) => operationId)).toEqual([])
  })

  test('has clients encode query parameters', async () => {
    const response = await createPublicApiApp().fetch(new Request('http://api.test/docs/openapi.json'))
    const text = await response.text()

    expect(text).toContain('"in":"query"')
    expect(text).not.toContain('allowReserved')
    expect(text).not.toContain('allowEmptyValue')
  })

  test('reads well: form upload, no safe-integer bounds, error codes as descriptions', async () => {
    const response = await createPublicApiApp().fetch(new Request('http://api.test/docs/openapi.json'))
    const text = await response.text()
    const upload = (JSON.parse(text) as UploadDocument).paths['/replays'].post

    expect(text).not.toContain(String(Number.MAX_SAFE_INTEGER))
    expect(Object.keys(upload.requestBody.content)).toEqual(['multipart/form-data'])
    expect(upload.responses['429']?.description).toBe('RATE_LIMITED, DAILY_LIMIT, TOO_MANY_PENDING')
  })
})
