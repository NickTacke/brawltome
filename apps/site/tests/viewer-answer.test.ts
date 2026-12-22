import { describe, expect, test } from 'bun:test'
import type { MatchDetailContract } from '@brawltome/contracts'
import type { ReplayTimelineInput } from '@brawltome/replay-viewer'
import { viewerAnswerOf, viewerMatchOf } from '../src/components/match/viewer/viewer-answer'
import { readInsights } from './match-fixtures'

type Art = MatchDetailContract['art']

const id = '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e6f'
const match = viewerMatchOf(readInsights('doubles-a'), { queue: '2v2', isRanked: true, hasTeams: true })
const ready: Art = { state: 'ready', manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test/' }
const drawing: Art = { state: 'queued', manifestUrl: null, baseUrl: null }
const timeline = { stepMs: 16, startStep: 0, endStep: 10, state: [], positions: {} } as unknown as ReplayTimelineInput

describe('the answer the viewer plays', () => {
  test('names the players, their legends and sides from the insights', () => {
    expect(match.players).toHaveLength(4)
    expect(match.players[0]).toMatchObject({ slot: 1, side: expect.any(Number), legendDisplayName: expect.any(String) })
    expect(match).toMatchObject({ queue: '2v2', isRanked: true, hasTeams: true })
  })

  test('is ready once the timeline and the art are there', () => {
    expect(viewerAnswerOf(id, match, { state: 'ready', timeline }, ready)).toEqual({
      state: 'ready',
      id,
      match,
      timeline,
      art: { manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test/' },
    })
  })

  test('waits on the timeline with nothing, and shows the lineup while the art is drawn', () => {
    expect(viewerAnswerOf(id, match, { state: 'loading' }, ready)).toBeUndefined()
    expect(viewerAnswerOf(id, match, { state: 'loading' }, drawing)).toEqual({ state: 'drawing', id, match })
  })

  test('a match whose file is read again waits on that', () => {
    expect(viewerAnswerOf(id, match, { state: 'none' }, drawing)).toEqual({ state: 'parsing', id })
  })

  test('art drawn again over an earlier export plays the earlier one meanwhile', () => {
    const redrawing: Art = { ...ready, state: 'queued' }

    expect(viewerAnswerOf(id, match, { state: 'ready', timeline }, redrawing)?.state).toBe('ready')
  })

  test('says why a match cannot be played', () => {
    const failedArt: Art = { state: 'failed', manifestUrl: null, baseUrl: null }
    const noArt: Art = { state: 'none', manifestUrl: null, baseUrl: null }

    const custom = { ...match, isRanked: false }

    expect(viewerAnswerOf(id, custom, { state: 'none' }, noArt)).toMatchObject({ reason: 'no-timeline' })
    expect(viewerAnswerOf(id, match, { state: 'none' }, noArt)).toMatchObject({ reason: 'expired' })
    expect(viewerAnswerOf(id, match, { state: 'failed' }, ready)).toMatchObject({ reason: 'parse-failed' })
    expect(viewerAnswerOf(id, match, { state: 'ready', timeline }, failedArt)).toMatchObject({ reason: 'art-failed' })
    expect(viewerAnswerOf(id, match, { state: 'ready', timeline }, noArt)).toMatchObject({ reason: 'no-art' })
  })
})
