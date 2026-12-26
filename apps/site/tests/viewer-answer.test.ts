import { describe, expect, test } from 'bun:test'
import type { MatchDetailContract } from '@brawltome/contracts'
import type { ReplayTimelineInput } from '@brawltome/replay-viewer'
import { isPlayable, viewerAnswerOf, viewerMatchOf } from '../src/components/match/viewer/viewer-answer'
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

  test('is being read while the timeline downloads, whatever the state of the art', () => {
    expect(viewerAnswerOf(id, match, { state: 'loading' }, ready)).toEqual({ state: 'parsing', id, match })
    expect(viewerAnswerOf(id, match, { state: 'loading' }, drawing)).toEqual({ state: 'parsing', id, match })
  })

  test('plays from its timeline while the art is drawn', () => {
    const answer = viewerAnswerOf(id, match, { state: 'ready', timeline }, drawing)

    expect(answer).toEqual({ state: 'drawing', id, match, timeline })
    expect(isPlayable(answer)).toBe(true)
  })

  test('gives the viewer the pictures it plays the match in before the art', () => {
    const kind = { queue: '2v2', isRanked: true, hasTeams: true }
    const mapFileUrl = 'https://art.test/maps/0123.json'

    const pictured = viewerMatchOf(readInsights('doubles-a'), {
      ...kind,
      mapFileUrl,
      mapPictureUrl: 'https://art.test/sheets/a.webp',
    })

    expect(pictured.players.every((player) => player.portraitUrl?.startsWith('/images/legends/'))).toBe(true)
    expect(pictured.map).toEqual({ url: mapFileUrl, baseUrl: 'https://art.test/' })
    expect(pictured.mapPictureUrl).toBe('https://art.test/sheets/a.webp')
    expect(pictured.weaponPictureUrls).toMatchObject({ Pistol: '/images/weapons/badges/Blasters.svg' })
    expect(pictured.weaponPictureUrls).not.toHaveProperty('Unarmed')
    expect(match.map).toBeNull()
  })

  test('a match whose file is read again waits on that', () => {
    expect(viewerAnswerOf(id, match, { state: 'none' }, drawing)).toEqual({ state: 'parsing', id, match })
  })

  test('art drawn again over an earlier export plays the earlier one meanwhile', () => {
    const redrawing: Art = { ...ready, state: 'queued' }

    expect(viewerAnswerOf(id, match, { state: 'ready', timeline }, redrawing)?.state).toBe('ready')
  })

  test('says why a match cannot be played', () => {
    const noArt: Art = { state: 'none', manifestUrl: null, baseUrl: null }
    const custom = { ...match, isRanked: false, queue: 'custom' }
    const unplayed = viewerAnswerOf(id, custom, { state: 'none' }, noArt)

    expect(unplayed).toMatchObject({ reason: 'no-timeline' })
    expect(isPlayable(unplayed)).toBe(false)
    expect(viewerAnswerOf(id, match, { state: 'none' }, noArt)).toMatchObject({ reason: 'expired' })

    const unranked = { ...match, isRanked: false, queue: 'unranked' }

    expect(viewerAnswerOf(id, unranked, { state: 'none' }, noArt)).toMatchObject({ reason: 'expired' })
    expect(viewerAnswerOf(id, match, { state: 'failed' }, ready)).toMatchObject({ reason: 'parse-failed' })
  })

  test('a match whose art failed or never comes still plays from its timeline', () => {
    const failedArt: Art = { state: 'failed', manifestUrl: null, baseUrl: null }
    const noArt: Art = { state: 'none', manifestUrl: null, baseUrl: null }
    const undrawn = viewerAnswerOf(id, match, { state: 'ready', timeline }, failedArt)

    expect(undrawn).toMatchObject({ reason: 'art-failed', timeline })
    expect(isPlayable(undrawn)).toBe(true)
    expect(viewerAnswerOf(id, match, { state: 'ready', timeline }, noArt)).toMatchObject({ reason: 'no-art', timeline })
  })
})
