import { describe, expect, test } from 'bun:test'
import { loadTopGuilds } from '../src/server/load-top-guilds'
import { stubFetch, useApiSettings } from './api-stub'
import { guildBoardBody } from './ranking-fixtures'

function answerWith(entryCount: number) {
  return () => ({ status: 200, body: guildBoardBody({ page: 1, entryCount, totalRows: entryCount }) })
}

describe('loadTopGuilds', () => {
  useApiSettings()

  test('reads the first page of guilds by all-time points', async () => {
    const urls = stubFetch(answerWith(30))

    await loadTopGuilds()

    expect(urls).toEqual(['/clans/board?order=allTime&page=1'])
  })

  test('keeps the top five in the order the api gave', async () => {
    stubFetch(answerWith(30))

    const guilds = await loadTopGuilds()

    expect(guilds?.map(({ place }) => place)).toEqual([1, 2, 3, 4, 5])
  })

  test('no ranked guilds is empty, not a failure', async () => {
    stubFetch(answerWith(0))

    expect(await loadTopGuilds()).toEqual([])
  })

  test('a failed read is null, so the page can still show', async () => {
    stubFetch(() => ({ status: 500, body: {} }))

    expect(await loadTopGuilds()).toBeNull()
  })
})
