import { describe, expect, test } from 'bun:test'
import { replayPreloads } from '../src/components/match/replay-preloads'
import { matchDetailOf } from './match-fixtures'

const baseUrl = 'https://art.test'
const ready = matchDetailOf('duel-a', { state: 'ready', manifestUrl: `${baseUrl}/m.json`, baseUrl })
const match = { ...ready, timelinePath: '/match/a/timeline', mapPictureUrl: `${baseUrl}/map.webp` }

describe('replayPreloads', () => {
  test('asks for the picture, the timeline and the manifest the way the page fetches them later', () => {
    expect(replayPreloads(match)).toEqual([
      { rel: 'preload', href: 'https://art.test/map.webp', as: 'image', fetchPriority: 'high' },
      { rel: 'preload', href: '/match/a/timeline', as: 'fetch', crossOrigin: 'anonymous' },
      { rel: 'preload', href: 'https://art.test/m.json', as: 'fetch', crossOrigin: 'anonymous' },
    ])
  })

  test('asks for nothing a match does not have, nor for art nothing can play', () => {
    const queued = { ...match, art: { state: 'queued', manifestUrl: null, baseUrl: null } as const }

    expect(replayPreloads(queued).map(({ href }) => href)).toEqual(['https://art.test/map.webp', '/match/a/timeline'])
    expect(replayPreloads({ ...match, timelinePath: null, mapPictureUrl: null })).toEqual([])
  })

  test('asks for nothing of a match whose page has no replay', () => {
    expect(replayPreloads({ ...match, insights: null })).toEqual([])
  })
})
