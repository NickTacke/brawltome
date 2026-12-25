import type { MatchInsights } from '@brawltome/contracts'
import type { Rect, ReplayTimelineInput, Timeline } from '@brawltome/replay-core'
import { stepOfTime } from '../../viewer/use-viewer-review'
import type { MatchStory } from '../match-story'
import { insightCode } from './cast-code'
import type { KoExit } from './ko-exits'
import { readKoExits } from './ko-exits'
import type { Point } from './point'
import type { Swings } from './swings'
import { readSwings } from './swings'
import type { TeamHit } from './team-hits'
import { hitsOf } from './timeline-hits'

// a move that landed, on an enemy or on a teammate
export type LiveHit = { timeMs: number; attacker: number; code: string; damage: number; at: Point }

// the match's replay once it has arrived: what every picture and drawing on the page is read from
export type MatchReplay = {
  source: ReplayTimelineInput
  timeline: Timeline
  exits: KoExit[]
  // in the order they landed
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

// the insights place a hit in the stage's box and one past it on the box's edge, so where it hit is the replay's
function readEnemyHits({ insights }: MatchInsights, source: ReplayTimelineInput): LiveHit[] {
  const { box, marks } = insights.stage
  const spots = new Map(hitsOf(source).map((hit) => [`${hit.step} ${hit.attacker} ${hit.target}`, hit.at]))

  return marks.hits.map(({ timeMs, attacker, target, move, weapon, damage, x, y }) => ({
    timeMs,
    attacker,
    code: insightCode(move, weapon),
    damage,
    at: spots.get(`${stepOfTime(source, timeMs)} ${attacker} ${target}`) ?? {
      x: box.minX + x * box.width,
      y: box.minY + y * box.height,
    },
  }))
}

type ReplaySources = {
  insights: MatchInsights
  story: MatchStory
  teamHits: TeamHit[]
  source: ReplayTimelineInput | null
  timeline: Timeline | null
}

export function readMatchReplay({ insights, story, teamHits, source, timeline }: ReplaySources): MatchReplay | null {
  if (!source || !timeline) {
    return null
  }

  const blast = blastOf(timeline)

  return {
    source,
    timeline,
    exits: blast ? readKoExits(story.kos, timeline, source, blast) : [],
    hits: [...readEnemyHits(insights, source), ...teamHits].toSorted((left, right) => left.timeMs - right.timeMs),
    teamHits,
    swings: readSwings(source, story.players),
  }
}
