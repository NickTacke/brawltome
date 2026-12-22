import type { SummaryPlayer } from '@brawltome/contracts'
import type { MatchStory, StoryKo } from '../match-story'
import { shareOf } from './timeline-place'

// the match as the damage everyone carried: a lane for each player, in it their lives, and each life as a climb from
// nothing to the KO that ended it

// a stretch of a life at one damage, as shares of that life
export type DamageStep = { from: number; to: number; damage: number }

// from and to are shares of the match
export type Life = { key: string; from: number; to: number; steps: DamageStep[]; ko: StoryKo | null }

export type DamageLane = { player: SummaryPlayer; lives: Life[] }

type Stock = MatchStory['stocks'][number]

function stepsOf({ tape, startMs, endMs }: Stock): DamageStep[] {
  const lengthMs = endMs - startMs

  return tape.flatMap(([timeMs, damage], index) => {
    const from = shareOf(timeMs - startMs, lengthMs)
    const to = shareOf((tape[index + 1]?.[0] ?? endMs) - startMs, lengthMs)

    return to > from ? [{ from, to, damage }] : []
  })
}

function lifeOf(stock: Stock, { kos, durationMs }: MatchStory): Life {
  const { slot, startMs, endMs, knockout } = stock

  return {
    key: `${slot}-${startMs}`,
    from: shareOf(startMs, durationMs),
    to: shareOf(endMs, durationMs),
    steps: stepsOf(stock),
    ko: kos.find(({ victim, timeMs }) => victim === slot && timeMs === knockout?.timeMs) ?? null,
  }
}

// the lanes of each side, in the order the page has them
export function damageLanesOf(story: MatchStory): DamageLane[][] {
  return story.sides.map(({ players }) =>
    players.map((player) => ({
      player,
      lives: story.stocks.filter(({ slot }) => slot === player.slot).map((stock) => lifeOf(stock, story)),
    })),
  )
}

// at this damage a life fills its lane: about where stocks end
const fullDamage = 200
// a fresh stock is still a line to follow
const leastHeight = 0.24

export function heightOf(damage: number): number {
  return leastHeight + (1 - leastHeight) * Math.min(damage / fullDamage, 1)
}
