import { describe, expect, test } from 'bun:test'
import { os } from '@orpc/server'
import { z } from 'zod'
import { listAreas } from '../src/docs/areas'
import { createMarkdown } from '../src/docs/markdown'
import { isOpenApiDocument } from '../src/docs/openapi'
import { renderArea } from '../src/docs/reference'
import type { OrpcContext } from '../src/orpc/context'
import { generatePublicDocument } from '../src/orpc/reference'

const baseUrl = 'https://api.test/v1'
const markdown = await createMarkdown({})

// goes through the generator the real document comes from, so the parameters have the shape it writes
async function renderEndpointWith(
  input: z.ZodObject,
  path: `/${string}` = '/players',
  output: z.ZodType = z.null(),
): Promise<string> {
  const router = {
    history: os
      .$context<OrpcContext>()
      .route({ method: 'GET', path, summary: 'Get the history', tags: ['players-api'] })
      .input(input)
      .output(output)
      .handler(() => null),
  }

  const section = { name: 'players-api', title: 'Players API', description: '' }
  const document = await generatePublicDocument(router, [section], '/v1')

  if (!isOpenApiDocument(document)) {
    throw new Error('the test router gave no OpenAPI document')
  }

  const [area] = listAreas(document)

  return renderArea(area, baseUrl, markdown.block, markdown.inline).html
}

function textOf(html: string): string {
  return html
    .replaceAll(/<[^>]+>/g, '')
    .replaceAll('&quot;', '"')
    .replaceAll('&#x26;', '&')
}

describe('docs query parameters', () => {
  test('lists them under a heading of their own, after the path parameters', async () => {
    const input = z.object({
      id: z.int().describe('The player'),
      mode: z.enum(['1v1', '2v2']).default('1v1').describe('Which `ladder`'),
      season: z
        .int()
        .describe('The season')
        .meta({ examples: [43] }),
    })

    const html = await renderEndpointWith(input, '/players/{id}/history')
    const [, pathPart, queryPart] = html.split(/<h3>(?:Path|Query) parameters<\/h3>/)

    expect(html.indexOf('Query parameters')).toBeGreaterThan(html.indexOf('Path parameters'))
    expect(textOf(pathPart)).toContain('id integer required')
    expect(textOf(pathPart)).not.toContain('mode')
    expect(textOf(queryPart)).toContain('mode "1v1" | "2v2" optional default "1v1"')
    expect(queryPart).toContain('Which <code>ladder</code>')
    expect(textOf(queryPart)).toContain('season integer required')
    expect(textOf(queryPart)).not.toContain('The player')
  })

  test('says what one that can be null falls back to', async () => {
    const input = z.object({
      region: z.string().default('EU').nullable(),
      partner: z.string().nullable().default(null),
    })

    const text = textOf(await renderEndpointWith(input))

    expect(text).toContain('region string optional nullable default "EU"')
    expect(text).toContain('partner string optional nullable default null')
  })

  test('gives no default on a field of the answer, which always has a value', async () => {
    const output = z.object({ limit: z.int().default(20) })
    const html = await renderEndpointWith(z.object({}), '/players', output)

    expect(textOf(html)).toContain('limit integer')
    expect(textOf(html)).not.toContain('default 20')
  })

  test('sends their examples in a quoted address, with a list as it reads', async () => {
    const input = z.object({
      id: z.string(),
      ids: z.string().meta({ examples: ['1,2,3'] }),
      name: z
        .string()
        .optional()
        .meta({ examples: ['Tom & "Jo" $1'] }),
    })

    const text = textOf(await renderEndpointWith(input, '/players/{id}/history'))

    expect(text).toContain(`curl "${baseUrl}/players/$ID/history?ids=1,2,3&name=Tom+%26+%22Jo%22+%241" \\`)
  })

  test('leaves an optional one without an example out, and the address as it was', async () => {
    const html = await renderEndpointWith(z.object({ since: z.string().optional() }))

    expect(textOf(html)).toContain(`curl ${baseUrl}/players \\`)
    expect(textOf(html)).toContain('since string optional')
  })

  test('refuses a required one without an example', async () => {
    const page = renderEndpointWith(z.object({ query: z.string() }))

    await expect(page).rejects.toThrow('the query parameter query of history has no example')
  })

  test('refuses an example that is not the text of the address', async () => {
    const page = renderEndpointWith(z.object({ ids: z.array(z.int()).meta({ examples: [[1, 2]] }) }))

    await expect(page).rejects.toThrow('the example of ids of history has to be text or a number')
  })
})
