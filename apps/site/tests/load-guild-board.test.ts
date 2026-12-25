import { describe, expect, test } from 'bun:test'
import { loadGuildBoard, loadGuildFind } from '../src/server/load-guild-board'
import { stubFetch, useApiSettings } from './api-stub'
import { guildsAnswer, listedGuild } from './guild-fixtures'

describe('loadGuildBoard', () => {
  useApiSettings()

  test('reads the asked page of the asked order', async () => {
    const urls = stubFetch(() => ({ status: 200, body: guildsAnswer({ page: 2, rowCount: 30, guilds: 61 }) }))
    const board = await loadGuildBoard('averageElo', 2)

    expect(urls).toEqual(['/guilds?order=averageElo&page=2&perPage=30'])
    expect(board?.guilds).toBe(61)
    expect(board?.standings).toHaveLength(30)
  })

  test("says which picture a guild's best player has", async () => {
    const answer = guildsAnswer({ page: 1, rowCount: 2, guilds: 2 })
    const [, second] = answer.standings

    if (second) {
      second.guild.oneVsOne.bestPlayer = null
    }

    stubFetch(() => ({ status: 200, body: answer }))

    const board = await loadGuildBoard('allTime', 1)

    expect(board?.standings.map(({ bestPlayerLegend }) => bestPlayerLegend)).toEqual(['bodvar', null])
  })

  test('is null when the read fails, so the page still shows its controls', async () => {
    stubFetch(() => ({ status: 503, body: {} }))

    expect(await loadGuildBoard('lastWeek', 1)).toBeNull()
  })
})

describe('loadGuildFind', () => {
  useApiSettings()

  test('asks the shown order for the typed text', async () => {
    const found = [{ place: 31, position: 33, guild: listedGuild(31) }]
    const urls = stubFetch(() => ({ status: 200, body: found }))

    expect(await loadGuildFind('xp', '#7 & co')).toEqual(found)
    expect(urls).toEqual(['/clans/board/find?order=xp&text=%237%20%26%20co'])
  })

  test('a failed read says nothing about the api', async () => {
    stubFetch(() => ({ status: 503, body: {} }))

    await expect(loadGuildFind('lastWeek', 'ada')).rejects.toThrow('guild find failed')
  })
})
