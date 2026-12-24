import { describe, expect, test } from 'bun:test'
import {
  MAX_PLAYERS_PER_REQUEST,
  mainLegendKey,
  playerAnswerSchema,
  playerHistoryInputSchema,
  playerHistorySchema,
  playerSearchInputSchema,
  playersInputSchema,
} from '../src/players'

function idsUpTo(count: number): string {
  return Array.from({ length: count }, (_, index) => index + 1).join(',')
}

describe('the ids of many players', () => {
  test('are read in the order asked, each once', () => {
    expect(playersInputSchema.parse({ ids: '3,1,3,2' })).toEqual({ ids: [3, 1, 2] })
    expect(playersInputSchema.parse({ ids: ' 3, 1 ' })).toEqual({ ids: [3, 1] })
  })

  test('are at most 100 different ones', () => {
    const most = idsUpTo(MAX_PLAYERS_PER_REQUEST)

    expect(playersInputSchema.parse({ ids: `${most},1,2` }).ids).toHaveLength(MAX_PLAYERS_PER_REQUEST)
    expect(playersInputSchema.safeParse({ ids: idsUpTo(MAX_PLAYERS_PER_REQUEST + 1) }).success).toBe(false)
  })

  test.each(['', ',', '1,', '1,,2', '0', '-1', '1.5', '1e3', 'jakey', '1;2', '2147483648'])('refuse "%s"', (ids) => {
    const [issue] = playersInputSchema.safeParse({ ids }).error?.issues ?? []

    expect(issue?.path[0]).toBe('ids')
  })
})

describe('the other questions about players', () => {
  test('a search takes 2 to 100 characters, without the spaces around them', () => {
    expect(playerSearchInputSchema.parse({ query: ' jakey ' })).toEqual({ query: 'jakey' })
    expect(playerSearchInputSchema.safeParse({ query: ' j ' }).success).toBe(false)
    expect(playerSearchInputSchema.safeParse({ query: 'j'.repeat(101) }).success).toBe(false)
  })

  test('a history takes a season from 40, a full ISO time and a mode', () => {
    const accepts = (changes: object) => playerHistoryInputSchema.safeParse({ id: 1, ...changes }).success

    expect(accepts({})).toBe(true)
    expect(accepts({ season: 40, since: '2026-12-23T18:00:00Z', mode: 'solo2v2' })).toBe(true)
    expect(accepts({ since: '2026-12-23T19:00:00.000+01:00' })).toBe(true)
    expect(accepts({ season: 39 })).toBe(false)
    expect(accepts({ since: '2026-12-23' })).toBe(false)
    expect(accepts({ mode: '3v3' })).toBe(false)
  })
})

describe('the answers', () => {
  const nobody = { brawlhallaId: 1, name: null, otherNames: [], mainLegend: null }

  test('take a player without a name or a standing', () => {
    const answer = { season: 43, player: { ...nobody, ranked: { oneVsOne: null, twoVsTwo: [], soloTwoVsTwo: null } } }

    expect(playerAnswerSchema.parse(answer)).toEqual(answer)
  })

  // our own site and other people's code keep working when an answer gets a new field
  test('take a field that was added later', () => {
    expect(playerHistorySchema.parse({ season: 43, ladders: [], career: null })).toEqual({ season: 43, ladders: [] })
  })
})

describe('mainLegendKey', () => {
  test('is the key of the legend, also where the game spells it another way', () => {
    expect(mainLegendKey({ mainLegend: { id: 23, name: 'Wu Shang' } })).toBe('wu shang')
    expect(mainLegendKey({ mainLegend: { id: 17, name: 'Red Raptor' } })).toBe('redraptor')
  })

  test('is null for a player we know no legend of', () => {
    expect(mainLegendKey({ mainLegend: null })).toBeNull()
  })
})
