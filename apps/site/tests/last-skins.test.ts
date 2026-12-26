import { describe, expect, test } from 'bun:test'
import { entryPlayers } from '../src/components/home/entry-players'
import { readLastSkins, withLastSkins } from '../src/server/last-skins'
import { stubFetch, stubLastSkins, useApiSettings } from './api-stub'

const ada = { brawlhallaId: 1, name: 'Ada', bestLegendNameKey: 'bodvar' }
const bo = { brawlhallaId: 2, name: 'Bo', bestLegendNameKey: 'nix' }
const solo = { identity: { type: 'one-vs-one-player' as const, player: bo } }
const team = { identity: { type: 'fixed-two-vs-two-team' as const, players: [ada, bo] as [typeof ada, typeof bo] } }

// the stub answers the skins itself, and nothing else is asked for here
function answerSkins(skins: Parameters<typeof stubLastSkins>[0]) {
  stubLastSkins(skins)

  stubFetch((url) => {
    throw new Error(`unexpected read of ${url}`)
  })
}

describe('the skins players wore last', () => {
  useApiSettings()

  test('are looked up by the legend they were worn on', async () => {
    answerSkins([
      { brawlhallaId: 1, legendKey: 'bodvar', skinId: 351 },
      { brawlhallaId: 1, legendKey: 'nix', skinId: 352 },
    ])

    const lastSkinOf = await readLastSkins([1, 2])

    expect([lastSkinOf(1, 'bodvar'), lastSkinOf(1, 'nix')]).toEqual([351, 352])
    expect([lastSkinOf(1, 'kor'), lastSkinOf(1, null), lastSkinOf(2, 'bodvar')]).toEqual([null, null, null])
  })

  test('go with the player who wore them, and a row without any stays as it was', async () => {
    answerSkins([{ brawlhallaId: 1, legendKey: 'bodvar', skinId: 351 }])

    const [dressedTeam, plainSolo] = await withLastSkins([team, solo])

    expect(dressedTeam && entryPlayers(dressedTeam).map(({ lastSkinId }) => lastSkinId)).toEqual([351, null])
    expect(plainSolo).toEqual(solo)
  })

  test('that cannot be read leave everyone in the skin of their legend', async () => {
    globalThis.fetch = (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch

    expect(await withLastSkins([team, solo])).toEqual([team, solo])
  })

  test('of nobody are not asked for', async () => {
    globalThis.fetch = (() => {
      throw new Error('nothing to ask')
    }) as unknown as typeof fetch

    expect(await withLastSkins([])).toEqual([])
  })
})
