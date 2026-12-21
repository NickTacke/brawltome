import type { MatchInsights } from '@brawltome/contracts'
import type { Rect, ReplayTimelineInput, Timeline } from '@brawltome/replay-core'
import { moveCode } from '../../review/move-notation'
import type { MatchStory } from '../match-story'
import type { KoExit } from './ko-exits'
import { readKoExits } from './ko-exits'
import type { Point } from './point'
import type { Swings } from './swings'
import { readSwings } from './swings'
import type { TeamHit } from './team-hits'
import { readTeamHits } from './team-hits'

// a move that landed, on an enemy or on a teammate
export type LiveHit = { timeMs: number; attacker: number; code: string; damage: number; at: Point }

// the match's replay once it has arrived: what every picture and drawing on the page is read from
export type MatchReplay = {
  source: ReplayTimelineInput
  timeline: Timeline
  exits: KoExit[]
  hits: LiveHit[]
  // moves that hit a teammate, in the order they happened
  teamHits: TeamHit[]
  // null for a replay that recorded no casts
  swings: Swings | null
}

// the box a player is out past; a level without blast lines ends where its camera does
function blastOf({ stage }: Timeline): Rect | null {
  return stage?.blastZones ?? stage?.cameraBounds ?? null
}

// the insights place a hit as a share of the stage's box
function readEnemyHits({ insights }: MatchInsights): LiveHit[] {
  const { box, marks } = insights.stage

  return marks.hits.map(({ timeMs, attacker, move, damage, x, y }) => ({
    timeMs,
    attacker,
    code: moveCode(move),
    damage,
    at: { x: box.minX + x * box.width, y: box.minY + y * box.height },
  }))
}

export function readMatchReplay(
  insights: MatchInsights,
  story: MatchStory,
  source: ReplayTimelineInput | null,
  timeline: Timeline | null,
): MatchReplay | null {
  if (!source || !timeline) {
    return null
  }

  const blast = blastOf(timeline)
  const teamHits = readTeamHits(source)

  return {
    source,
    timeline,
    exits: blast ? readKoExits(story.kos, timeline, source, blast) : [],
    hits: [...readEnemyHits(insights), ...teamHits],
    teamHits,
    swings: readSwings(source, story.players),
  }
}
