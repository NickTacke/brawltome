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

describe('public API reference', () => {
  test('lists only the procedures of public sections', async () => {
    const response = await createPublicApiApp().fetch(new Request('http://api.test/docs/openapi.json'))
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
    expect(document.info.description).toContain('## Errors')
  })

  test('reads well: form upload, no safe-integer bounds, error codes as descriptions', async () => {
    const response = await createPublicApiApp().fetch(new Request('http://api.test/docs/openapi.json'))
    const text = await response.text()
    const upload = (JSON.parse(text) as UploadDocument).paths['/replay-api/parses'].post

    expect(text).not.toContain(String(Number.MAX_SAFE_INTEGER))
    expect(Object.keys(upload.requestBody.content)).toEqual(['multipart/form-data'])
    expect(upload.responses['429']?.description).toBe('RATE_LIMITED, DAILY_LIMIT, TOO_MANY_PENDING')
  })
})
