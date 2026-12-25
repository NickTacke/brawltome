import { describe, expect, test } from 'bun:test'
import { loadTopPlayers } from '../src/server/load-top-players'
import { stubFetch, useApiSettings } from './api-stub'
import { leaderboardBody } from './ranking-fixtures'

const board = (entryCount: number) => leaderboardBody({ page: 1, entryCount, totalRows: entryCount })

describe('loadTopPlayers', () => {
  useApiSettings()

  test('reads the first page of the chosen board', async () => {
    const urls = stubFetch(() => ({ status: 200, body: board(30) }))

    await loadTopPlayers('2v2', 'US-E')

    expect(urls).toEqual(['/leaderboards/2v2/US-E?page=1'])
  })

  test('keeps the top five in the order the api gave', async () => {
    stubFetch(() => ({ status: 200, body: board(30) }))

    const players = await loadTopPlayers('1v1', 'EU')

    expect(players?.map(({ standing }) => standing)).toEqual([1, 2, 3, 4, 5])
  })

  test('a board with no rows is empty, not a failure', async () => {
    stubFetch(() => ({ status: 200, body: board(0) }))

    expect(await loadTopPlayers('1v1', 'EU')).toEqual([])
  })

  test('a board that is not published yet is empty', async () => {
    const unpublished = { status: 'unavailable', reason: 'not_yet_published', mode: '3v3', page: 1, pageSize: 30 }

    stubFetch(() => ({ status: 200, body: unpublished }))

    expect(await loadTopPlayers('3v3', 'all')).toEqual([])
  })

  test('a failed read is null, so the page can still show', async () => {
    stubFetch(() => ({ status: 503, body: {} }))

    expect(await loadTopPlayers('1v1', 'EU')).toBeNull()
  })
})
