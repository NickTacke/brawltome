import type { MatchInsights, SummaryPlayer } from '@brawltome/contracts'
import { comparePlayers } from '../review/lane-players'

export type StoryKo = {
  timeMs: number
  victim: number
  killer: number | null
  damage: number
}

export type StorySide = { side: number; players: SummaryPlayer[]; isWinner: boolean }

export type MatchStory = {
  durationMs: number
  players: SummaryPlayer[]
  sides: StorySide[]
  kos: StoryKo[]
}

function readKos({ insights }: MatchInsights): StoryKo[] {
  return insights.knockouts.map(({ timeMs, victim, killer, damage }) => ({ timeMs, victim, killer, damage }))
}

function readSides(players: SummaryPlayer[]): StorySide[] {
  const sides = [...new Set(players.map((player) => player.side))]

  return sides.map((side) => {
    const ofSide = players.filter((player) => player.side === side)

    return { side, players: ofSide, isWinner: ofSide.some((player) => player.isWinner) }
  })
}

// winners first, as everywhere on the match page
export function readMatchStory(insights: MatchInsights): MatchStory {
  const players = [...insights.summary.players].sort(comparePlayers)

  return {
    durationMs: insights.summary.durationMs,
    players,
    sides: readSides(players),
    kos: readKos(insights),
  }
}
