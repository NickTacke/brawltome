import { sum } from './ladder'

const fewestGames = 10
const gamesPerBar = 5
const lastBarFrom = 100

export type GamesBar = { from: number; players: number }

// both take the players by their number of games, so index 20 holds everyone on exactly 20 games
export function gamesBars(playersByGames: readonly number[]): GamesBar[] {
  const barCount = (lastBarFrom - fewestGames) / gamesPerBar + 1

  return Array.from({ length: barCount }, (_, bar) => {
    const from = fewestGames + bar * gamesPerBar
    const to = from === lastBarFrom ? undefined : from + gamesPerBar

    return { from, players: sum(playersByGames.slice(from, to)) }
  })
}

export function medianGames(playersByGames: readonly number[]): number {
  const half = sum(playersByGames) / 2
  let seen = 0

  return playersByGames.findIndex((players) => {
    seen += players

    return seen >= half
  })
}

export function shareFromGames(playersByGames: readonly number[], games: number): number {
  return sum(playersByGames.slice(games)) / Math.max(sum(playersByGames), 1)
}
