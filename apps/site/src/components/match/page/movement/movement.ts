import type { MatchPlayer } from '../../match-players'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { fastFallStepsOf } from './fast-falls'

// the ways of moving the section counts, in the order it shows them
export const moveKinds = ['jumps', 'dashes', 'dashJumps', 'fastFalls', 'dodges', 'gravityCancels'] as const

export type MoveKind = (typeof moveKinds)[number]

export const moveWords: Record<MoveKind, string> = {
  jumps: 'Jumps',
  dashes: 'Dashes',
  dashJumps: 'Dash jumps',
  fastFalls: 'Fast falls',
  dodges: 'Dodges',
  gravityCancels: 'Gravity cancels',
}

// how a player moved: how often, and for how long they were in the match to do it. a count is null when the
// match can't tell it
export type PlayerMovement = {
  player: MatchPlayer
  playMs: number
  counts: Record<MoveKind, number | null>
}

// the time of all their lives. a player who is out early had less time to move than the others
function playMsOf(story: MatchStory, slot: number): number {
  const lives = story.stocks.filter((stock) => stock.slot === slot)

  return lives.reduce((sum, { startMs, endMs }) => sum + (endMs - startMs), 0)
}

// jumps count the ones in the air too. fast falls are the only count the timeline is needed for
function readOne(story: MatchStory, player: MatchPlayer, replay: MatchReplay | null): PlayerMovement {
  const { slot, extras, insight } = player
  const fastFalls = replay ? fastFallStepsOf(replay.source, replay.timeline, slot) : null

  return {
    player,
    playMs: playMsOf(story, slot),
    counts: {
      jumps: extras.jumps,
      dashes: extras.dashes,
      dashJumps: extras.dashJumps,
      fastFalls: fastFalls?.length ?? null,
      dodges: player.player.dodges,
      gravityCancels: insight.oddities.gravityCancels,
    },
  }
}

export function readMovement(story: MatchStory, players: MatchPlayer[], replay: MatchReplay | null): PlayerMovement[] {
  return players.map((player) => readOne(story, player, replay))
}

const minuteMs = 60_000

// how often in a minute of their own time in the match
export function perMinute(count: number, playMs: number): number {
  return playMs > 0 ? (count * minuteMs) / playMs : 0
}

// a count, or how often a minute, which is the number to compare when the players were in the match for
// different times
export type Measure = 'total' | 'rate'

export function amountOf({ counts, playMs }: PlayerMovement, kind: MoveKind, measure: Measure): number | null {
  const count = counts[kind]

  if (count === null) {
    return null
  }

  return measure === 'total' ? count : perMinute(count, playMs)
}

// a rate under ten keeps a decimal, as 0.4 a minute is not 0
export function amountSaid(amount: number | null, measure: Measure): string {
  if (amount === null) {
    return '–'
  }

  const tenths = Math.round(amount * 10) / 10

  return measure === 'rate' && tenths > 0 && tenths < 10 ? tenths.toFixed(1) : String(Math.round(amount))
}

// everybody was in the match about as long, so their counts can be compared as they are
const evenShare = 0.85

export function isEvenPlay(movement: PlayerMovement[]): boolean {
  const times = movement.map(({ playMs }) => playMs)

  return Math.min(...times) >= Math.max(...times) * evenShare
}
