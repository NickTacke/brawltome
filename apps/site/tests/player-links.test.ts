import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { PlayerLink } from '../src/components/guild/PlayerLink'
import { lineOf } from '../src/components/matches/list/line-of'
import { MatchLine } from '../src/components/matches/list/MatchLine'
import { sortedAliases } from '../src/components/player/AliasesButton'
import { matchDetailOf } from './match-fixtures'

afterEach(() => {
  spyOn(String.prototype, 'localeCompare').mockRestore()
})

describe('PlayerLink', () => {
  // the router preloads on hover, and each player page is six internal reads
  test('does not load a player when a roster row is hovered', () => {
    const link = PlayerLink({ playerId: 7, className: '', children: null })

    expect(link.props.preload).toBe(false)
  })
})

describe('MatchLine', () => {
  // opening a match has its art drawn, which a mouse passing over a list must not
  test('does not open a match when its line is hovered', () => {
    const match = matchDetailOf('duel-a', { state: 'none', manifestUrl: null, baseUrl: null })
    const players = match.players.map((player) => ({ ...player, brawlhallaId: player.brawlhallaId ?? 0 }))
    const playerId = players[0]?.brawlhallaId ?? 0
    const row = MatchLine({ line: lineOf({ ...match, players }, playerId), playerId, mark: undefined })
    const link = [row.props.children].flat().find((child) => child?.props?.to === '/match/$id')

    expect(link.props.preload).toBe(false)
  })
})

describe('sortedAliases', () => {
  test('sorts by name', () => {
    expect(sortedAliases(['Zed', 'Abe'])).toEqual(['Abe', 'Zed'])
  })

  // the browser's own locale can order names differently from the server, which breaks hydration
  test('sorts in one fixed locale', () => {
    const compare = spyOn(String.prototype, 'localeCompare')

    sortedAliases(['Zed', 'Abe'])

    expect(compare.mock.calls.every((call) => call[1] === 'en')).toBe(true)
  })
})
