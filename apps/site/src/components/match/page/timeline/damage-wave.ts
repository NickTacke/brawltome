import type { SummaryPlayer } from '@brawltome/contracts'
import type { MatchStory, StoryKo } from '../match-story'
import { shareOf } from './timeline-place'

// the match as it went, cut into short even stretches: the damage each side landed in one, up for the first side and
// down for the other, with who was knocked out on the side that took the stock

export type WavePart = { slot: number; share: number }

// a side's damage in one stretch: which stretch, how tall it stands, and which of its players landed how much of that
export type WaveColumn = { stretch: number; height: number; parts: WavePart[] }

export type Wave = { up: WaveColumn[]; down: WaveColumn[] }

export type WaveKo = { key: string; victim: SummaryPlayer; isUp: boolean; at: number; ko: StoryKo }

type LandedHit = { attacker: number; timeMs: number; damage: number }

function isFirstSide({ sides }: MatchStory, slot: number): boolean {
  return sides[0]?.players.some((player) => player.slot === slot) ?? false
}

function hitsOf({ openings }: MatchStory): LandedHit[] {
  return openings.flatMap(({ attacker, startMs, hits }) =>
    hits.map(({ offsetMs, damage }) => ({ attacker, timeMs: startMs + offsetMs, damage })),
  )
}

// the smallest hit still shows
const leastHeight = 0.2
// the tallest stretches all reach the top from here on, so one long string doesn't flatten the rest
const fullHeightRank = 0.9

function heightOf(damage: number, full: number): number {
  return damage > 0 ? leastHeight + (1 - leastHeight) * Math.min(damage / full, 1) : 0
}

function fullDamageOf(totals: number[]): number {
  const landed = totals.filter((total) => total > 0).toSorted((left, right) => left - right)

  return landed[Math.floor((landed.length - 1) * fullHeightRank)] ?? 1
}

const totalOf = (landed: Map<number, number>) => [...landed.values()].reduce((sum, damage) => sum + damage, 0)

function columnOf(landed: Map<number, number>, stretch: number, full: number): WaveColumn {
  const total = totalOf(landed)
  const parts = [...landed].map(([slot, damage]) => ({ slot, share: damage / total }))

  // teammates always stand on each other in the same order
  return { stretch, height: heightOf(total, full), parts: parts.sort((left, right) => left.slot - right.slot) }
}

export function waveOf(story: MatchStory, count: number): Wave {
  const landed = Array.from({ length: count }, () => ({
    up: new Map<number, number>(),
    down: new Map<number, number>(),
  }))

  for (const { attacker, timeMs, damage } of hitsOf(story)) {
    const index = Math.min(Math.floor(shareOf(timeMs, story.durationMs) * count), count - 1)
    const side = landed[index]?.[isFirstSide(story, attacker) ? 'up' : 'down']

    if (damage > 0) {
      side?.set(attacker, (side.get(attacker) ?? 0) + damage)
    }
  }

  const full = fullDamageOf(landed.flatMap(({ up, down }) => [totalOf(up), totalOf(down)]))

  return {
    up: landed.map(({ up }, stretch) => columnOf(up, stretch, full)),
    down: landed.map(({ down }, stretch) => columnOf(down, stretch, full)),
  }
}

export function waveKosOf(story: MatchStory): WaveKo[] {
  return story.kos.flatMap((ko) => {
    const victim = story.players.find((player) => player.slot === ko.victim)
    const at = shareOf(ko.timeMs, story.durationMs)

    return victim ? [{ key: `${ko.victim}-${ko.timeMs}`, victim, isUp: !isFirstSide(story, ko.victim), at, ko }] : []
  })
}
