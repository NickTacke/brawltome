import type { Night, NightMatch } from './night'
import type { Scene } from './use-scenes'

export type WindowRow = {
  key: string
  names: string
  legend: string | null
  // null while the match is played
  result: { isWin: boolean; change: number } | null
  is2v2: boolean
  // since the match started
  minutesAgo: number
}

export type WindowState = {
  name: string
  tier: string
  rating: number
  wins: number
  losses: number
  change: number
  rows: WindowRow[]
}

const minutesAMatch = 5
const minutesAQueue = 3

function startOf(matchIndex: number): number {
  return matchIndex * (minutesAMatch + minutesAQueue)
}

function rowOf(match: NightMatch, hasEnded: boolean, minutesAgo: number): WindowRow {
  return {
    key: match.key,
    names: match.opponents.map(({ name }) => name).join(' + '),
    legend: match.opponents[0]?.legend ?? null,
    result: hasEnded ? { isWin: match.isWin, change: match.eloAfter - match.eloBefore } : null,
    is2v2: match.mode === '2v2',
    minutesAgo,
  }
}

// what the app's window says during a scene: a match is on the list from its loading screen, and its result comes
// with the results. the standing is the 1v1 one, so only a 1v1 moves it
export function windowDuring({ you, earlier, matches }: Night, { matchIndex, moment }: Scene): WindowState {
  const now = startOf(matchIndex) + (moment === 'ends' ? minutesAMatch : 0)
  const endedCount = matchIndex + (moment === 'ends' ? 1 : 0)
  const solo = matches.slice(0, endedCount).filter(({ mode }) => mode === '1v1')
  const soloWins = solo.filter(({ isWin }) => isWin).length

  const played = matches
    .slice(0, matchIndex + 1)
    .map((match, index) => rowOf(match, index < endedCount, now - startOf(index)))
    .toReversed()

  const before = earlier.map(
    ({ key, name, legend, isWin, change, minutesAgo }): WindowRow => ({
      key,
      names: name,
      legend,
      result: { isWin, change },
      is2v2: false,
      minutesAgo: minutesAgo + now,
    }),
  )

  return {
    name: you.name,
    tier: you.tier,
    rating: solo.at(-1)?.eloAfter ?? you.rating,
    wins: you.wins + soloWins,
    losses: you.losses + solo.length - soloWins,
    change: you.change + solo.reduce((sum, match) => sum + match.eloAfter - match.eloBefore, 0),
    rows: [...played, ...before],
  }
}
