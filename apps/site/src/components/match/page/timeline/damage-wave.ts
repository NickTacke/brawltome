import type { SummaryPlayer } from '@brawltome/contracts'
import type { MatchStory, StoryKo } from '../match-story'
import { shareOf } from './timeline-place'

// the match as it went: every opening where it began, as tall as its damage, up for the first side and down for the
// other, with who was knocked out on the side that took the stock

export type WaveBar = {
  key: number
  attacker: number
  isUp: boolean
  // shares of the match and of the tallest bar
  from: number
  length: number
  height: number
}

export type WaveKo = { key: string; victim: SummaryPlayer; isUp: boolean; at: number; ko: StoryKo }

function isFirstSide({ sides }: MatchStory, slot: number): boolean {
  return sides[0]?.players.some((player) => player.slot === slot) ?? false
}

// the smallest hit still shows, and one long string leaves the others tall enough to tell apart
const leastHeight = 0.12

function heightOf(damage: number, most: number): number {
  return leastHeight + (1 - leastHeight) * Math.sqrt(Math.max(damage, 0) / most)
}

export function waveBarsOf(story: MatchStory): WaveBar[] {
  const { openings, durationMs } = story
  const most = Math.max(...openings.map(({ damage }) => damage), 1)

  return openings.map(({ index, attacker, startMs, endMs, damage }) => {
    const from = shareOf(startMs, durationMs)

    return {
      key: index,
      attacker,
      isUp: isFirstSide(story, attacker),
      from,
      length: shareOf(endMs, durationMs) - from,
      height: heightOf(damage, most),
    }
  })
}

export function waveKosOf(story: MatchStory): WaveKo[] {
  return story.kos.flatMap((ko) => {
    const victim = story.players.find((player) => player.slot === ko.victim)
    const at = shareOf(ko.timeMs, story.durationMs)

    return victim ? [{ key: `${ko.victim}-${ko.timeMs}`, victim, isUp: !isFirstSide(story, ko.victim), at, ko }] : []
  })
}
