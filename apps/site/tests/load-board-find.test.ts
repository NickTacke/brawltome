import { describe, expect, test } from 'bun:test'
import { loadBoardFind } from '../src/server/load-board-find'
import { stubFetch, useApiSettings } from './api-stub'

const row = {
  standing: 7,
  region: 'EU',
  rating: 2300,
  identity: { type: 'one-vs-one-player', player: { brawlhallaId: 42, name: 'Ada' } },
}

describe('loadBoardFind', () => {
  useApiSettings()

  test('asks the chosen board for the typed text', async () => {
    const urls = stubFetch(() => ({ status: 200, body: [row] }))

    expect(await loadBoardFind({ mode: '2v2', region: 'US-E', text: '#7 & co' })).toMatchObject([{ standing: 7 }])
    expect(urls).toEqual(['/leaderboards/2v2/US-E/find?text=%237%20%26%20co'])
  })

  test('a failed read says nothing about the api', async () => {
    stubFetch(() => ({ status: 503, body: {} }))

    await expect(loadBoardFind({ mode: '1v1', region: 'all', text: 'ada' })).rejects.toThrow('board find failed')
  })
})
