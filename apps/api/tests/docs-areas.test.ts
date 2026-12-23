import { describe, expect, test } from 'bun:test'
import { listAreas } from '../src/docs/areas'
import { createMarkdown } from '../src/docs/markdown'
import type { OpenApiDocument, Operation } from '../src/docs/openapi'
import { renderOverview } from '../src/docs/overview'
import { findReferenceTarget } from '../src/docs/pages'

function operation(tag: string, summary: string): Operation {
  return { operationId: summary, summary, tags: [tag], responses: {} }
}

const document: OpenApiDocument = {
  info: {},
  tags: [
    { name: 'replay-api', 'x-displayName': 'Replay API' },
    { name: 'players-api', 'x-displayName': 'Players API' },
  ],
  paths: {
    '/parses': { post: operation('replay-api', 'Upload a replay') },
    '/players': { get: operation('players-api', 'Get many players') },
    '/players/{id}': { get: operation('players-api', 'Get a player') },
  },
}

const areas = listAreas(document)
const markdown = await createMarkdown({})

describe('docs with two areas', () => {
  test('lists each area on the overview with only its own endpoints', () => {
    const { html } = renderOverview('', areas, markdown)
    const [, replays, players] = html.split('<section class="area-index">')

    expect(replays).toContain('<a href="/docs/reference/replay-api">Replay API</a> <span>1 endpoint</span>')
    expect(replays).toContain('href="/docs/reference/replay-api#upload-a-replay"')
    expect(replays).not.toContain('/players')
    expect(players).toContain('<a href="/docs/reference/players-api">Players API</a> <span>2 endpoints</span>')
    expect(players).toContain('href="/docs/reference/players-api#get-a-player"')
  })

  test('sends /docs/reference to that list', () => {
    const [path, anchor] = findReferenceTarget(areas).split('#')

    expect(path).toBe('/docs')
    expect(renderOverview('', areas, markdown).html).toContain(`id="${anchor}"`)
  })
})
