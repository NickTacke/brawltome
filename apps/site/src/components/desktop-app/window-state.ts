import type { Night, NightMatch } from './night'

export type WindowRow = {
  key: string
  names: string
  legend: string | null
  isWin: boolean
  change: number
  is2v2: boolean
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

// how long a match and its queue take, so the list ages as the night goes on
const minutesAMatch = 8

function rowOf(match: NightMatch, minutesAgo: number): WindowRow {
  return {
    key: match.key,
    names: match.opponents.map(({ name }) => name).join(' + '),
    legend: match.opponents[0]?.legend ?? null,
    isWin: match.isWin,
    change: match.eloAfter - match.eloBefore,
    is2v2: match.mode === '2v2',
    minutesAgo,
  }
}

// what the app's window says once the first matches of the night have ended. the standing is the 1v1 one, so
// only a 1v1 moves it
export function windowAfter({ you, earlier, matches }: Night, endedCount: number): WindowState {
  const ended = matches.slice(0, endedCount)
  const solo = ended.filter(({ mode }) => mode === '1v1')
  const lastSolo = solo.at(-1)
  const soloWins = solo.filter(({ isWin }) => isWin).length
  const played = ended.map((match, index) => rowOf(match, (ended.length - 1 - index) * minutesAMatch)).toReversed()

  const before = earlier.map(
    ({ key, name, legend, isWin, change, minutesAgo }): WindowRow => ({
      key,
      names: name,
      legend,
      isWin,
      change,
      is2v2: false,
      minutesAgo: minutesAgo + ended.length * minutesAMatch,
    }),
  )

  return {
    name: you.name,
    tier: you.tier,
    rating: lastSolo?.eloAfter ?? you.rating,
    wins: you.wins + soloWins,
    losses: you.losses + solo.length - soloWins,
    change: you.change + solo.reduce((sum, match) => sum + match.eloAfter - match.eloBefore, 0),
    rows: [...played, ...before],
  }
}
