import { describe, expect, test } from 'bun:test'
import {
  guildAnswerSchema,
  guildsAnswerSchema,
  ladderAnswerSchema,
  legendPlayersAnswerSchema,
  playerAnswerSchema,
  playerHistorySchema,
  playerLegendPlacesSchema,
  playerSearchAnswerSchema,
  playersAnswerSchema,
  replayArtSchema,
  replayDataSchema,
  replayParseSchema,
  replayTimelineSchema,
  replayVisibilityAnswerSchema,
} from '@brawltome/contracts'
import type { z } from 'zod'
import { answerExamples, formatAnswer } from '../src/docs/answers'
import type { OpenApiDocument } from '../src/docs/openapi'
import { listEndpoints } from '../src/docs/openapi'
import { createPublicApiApp } from './fixtures/public-api-app'

const app = createPublicApiApp()

// the contract each operation answers with, to check its example against
const answerSchemas: Record<string, z.ZodType> = {
  'player.byId': playerAnswerSchema,
  'player.byIds': playersAnswerSchema,
  'player.search': playerSearchAnswerSchema,
  'player.history': playerHistorySchema,
  'player.ladder': ladderAnswerSchema,
  'statistics.legendPlayers': legendPlayersAnswerSchema,
  'statistics.playerLegendPlaces': playerLegendPlacesSchema,
  'clan.guild': guildAnswerSchema,
  'clan.guilds': guildsAnswerSchema,
  'replays.submit': replayParseSchema,
  'replays.byId': replayParseSchema,
  'replays.setVisibility': replayVisibilityAnswerSchema,
  'replays.data': replayDataSchema,
  'replays.timeline': replayTimelineSchema,
  'replays.art': replayArtSchema,
}

async function fetchDocument(): Promise<OpenApiDocument> {
  const response = await app.fetch(new Request('http://api.test/docs/openapi.json'))

  return (await response.json()) as OpenApiDocument
}

describe('docs answer examples', () => {
  test('has an example for every public operation that answers JSON', async () => {
    const endpoints = listEndpoints(await fetchDocument())
    const answering = endpoints.filter((endpoint) => endpoint.operation.responses['200']?.content?.['application/json'])
    const operationIds = answering.map((endpoint) => endpoint.operation.operationId)

    expect(operationIds.sort()).toEqual(Object.keys(answerExamples).sort())
  })

  test('fits the contract of its operation', () => {
    for (const [operationId, example] of Object.entries(answerExamples)) {
      const schema = answerSchemas[operationId]

      // the contracts aren't strict, so parsing drops a key they don't know and the comparison catches it
      expect(schema?.parse(example)).toEqual(example)
    }
  })

  test('shows the example under the request, labelled with its status', async () => {
    const response = await app.fetch(new Request('http://api.test/docs/reference/replays'))
    const html = await response.text()
    const section = html.slice(html.indexOf('id="get-the-art"'))

    expect(section).toContain(
      '<div class="answer-example"><div class="code-block"><div class="code-head"><span class="code-label">200</span>',
    )

    expect(section).toContain('art.brawltome.app')
  })
})

describe('formatAnswer', () => {
  test('keeps a short list on one line and breaks a long object over lines', () => {
    const answer = {
      step: 421,
      series: [
        [0, true],
        [143, false],
      ],
      name: 'a name long enough to break the line',
    }

    expect(formatAnswer(answer)).toBe(
      [
        '{',
        '  "step": 421,',
        '  "series": [[0,true],[143,false]],',
        '  "name": "a name long enough to break the line"',
        '}',
      ].join('\n'),
    )
  })

  test('reads back as the same value', () => {
    for (const example of Object.values(answerExamples)) {
      expect(JSON.parse(formatAnswer(example))).toEqual(example)
    }
  })
})
