import { formatDayAndMonth } from '../../../lib'
import type { ChartPoint } from '../rating-seasons'

const dayMs = 86_400_000

// some days of a season and what was played in them. the graph runs over games, so the more games the wider
export type ChartPart = {
  key: number
  from: number
  to: number
  // the reading its first games were counted from. they were played after it
  after: number
  // the first and last day it covers
  start: number
  end: number
  change: number
  games: number
  wins: number
}

type Days = Omit<ChartPart, 'key' | 'from' | 'to'>

function dayOf(time: number): number {
  return Math.floor(time / dayMs)
}

function joined(first: Days, second: Days): Days {
  return {
    after: first.after,
    start: first.start,
    end: second.end,
    change: first.change + second.change,
    games: first.games + second.games,
    wins: first.wins + second.wins,
  }
}

// games counted at a reading days after the one before were played somewhere in between, so they start the day after it
function firstDay(before: ChartPoint, point: ChartPoint): number {
  return dayOf(point.time) - dayOf(before.time) > 1 ? before.time + dayMs : point.time
}

function playedDays(points: ChartPoint[]): Days[] {
  const days: Days[] = []
  let [before] = points

  for (const point of points) {
    // the ladder can answer with an older standing once more
    if (point.games < before.games) {
      continue
    }

    if (point.games === before.games) {
      before = point

      continue
    }

    const played = {
      after: before.time,
      start: firstDay(before, point),
      end: point.time,
      change: point.rating - before.rating,
      games: point.games - before.games,
      wins: point.wins - before.wins,
    }

    const open = days.at(-1)

    if (open && dayOf(open.end) === dayOf(point.time)) {
      days[days.length - 1] = joined(open, played)
    } else {
      days.push(played)
    }

    before = point
  }

  return days
}

// everything the readings of a season saw being played, null when that is nothing
export function playedStretch(points: ChartPoint[]): Omit<Days, 'after'> | null {
  const days = playedDays(points)

  return days.length > 0 ? days.reduce(joined) : null
}

// the shortest day joins its shorter neighbour until each has room for its label
function withRoom(days: Days[], fewestGames: number): Days[] {
  const games = days.map((day) => day.games)
  const shortest = games.indexOf(Math.min(...games))

  if (days.length < 2 || games[shortest] >= fewestGames) {
    return days
  }

  const gamesAt = (index: number) => games[index] ?? Number.POSITIVE_INFINITY
  const first = gamesAt(shortest + 1) < gamesAt(shortest - 1) ? shortest : shortest - 1

  return withRoom(days.toSpliced(first, 2, joined(days[first], days[first + 1])), fewestGames)
}

// `narrowest` is a share of the width
export function partsOf(points: ChartPoint[], narrowest: number): ChartPart[] {
  const days = playedDays(points)
  const allGames = days.reduce((sum, { games }) => sum + games, 0)
  let played = 0

  return withRoom(days, allGames * narrowest).map((part) => {
    const from = played / allGames

    played += part.games

    return { ...part, key: part.after, from, to: played / allGames }
  })
}

// `21 Dec`, `17 – 20 Dec` or `28 Nov – 2 Dec`
export function partLabel({ start, end }: Pick<ChartPart, 'start' | 'end'>): string {
  if (dayOf(start) === dayOf(end)) {
    return formatDayAndMonth(end)
  }

  const isOneMonth = new Date(start).getUTCMonth() === new Date(end).getUTCMonth()
  const first = isOneMonth ? String(new Date(start).getUTCDate()) : formatDayAndMonth(start)

  return `${first} – ${formatDayAndMonth(end)}`
}
