import { describe, expect, test } from 'bun:test'
import { loadGuildBoard, loadGuildFind } from '../src/server/load-guild-board'
import { stubFetch, useApiSettings } from './api-stub'
import { guildBoardBody } from './ranking-fixtures'

describe('loadGuildBoard', () => {
  useApiSettings()

  test('reads the asked page of the asked order', async () => {
    const urls = stubFetch(() => ({ status: 200, body: guildBoardBody({ page: 2, entryCount: 30, totalRows: 61 }) }))
    const board = await loadGuildBoard('averageElo', 2)

    expect(urls).toEqual(['/clans/board?order=averageElo&page=2'])
    expect(board?.entries).toHaveLength(30)
  })

  test('is null when the read fails, so the page still shows its controls', async () => {
    stubFetch(() => ({ status: 503, body: {} }))

    expect(await loadGuildBoard('lastWeek', 1)).toBeNull()
  })
})

describe('loadGuildFind', () => {
  useApiSettings()

  test('asks the shown order for the typed text', async () => {
    const [guild] = guildBoardBody({ page: 1, entryCount: 1, totalRows: 1 }).entries
    const urls = stubFetch(() => ({ status: 200, body: [{ ...guild, page: 1 }] }))

    expect(await loadGuildFind('xp', '#7 & co')).toMatchObject([{ clanId: 10, page: 1 }])
    expect(urls).toEqual(['/clans/board/find?order=xp&text=%237%20%26%20co'])
  })

  test('a failed read says nothing about the api', async () => {
    stubFetch(() => ({ status: 503, body: {} }))

    await expect(loadGuildFind('lastWeek', 'ada')).rejects.toThrow('guild find failed')
  })
})
