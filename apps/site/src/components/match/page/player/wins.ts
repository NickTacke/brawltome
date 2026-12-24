import { isTimed } from '../../places'
import type { MatchStory, StoryKo, StoryMoment } from '../match-story'
import { killingHitsOf } from '../match-story'
import type { Finding } from './finding'
import { countMoves, rankFindings } from './finding'
import { killChancesOf } from './kill-chances'
import { countOpenings, damageOf, hardestFirst, momentsWonBy } from './own-moments'
import type { Situation } from './situation'
import { situationOf } from './situation'

// what the enemy was committed to when the player got in
const titles: Record<Situation, string> = {
  attacking: 'Punished their attack',
  air: 'Caught in the air',
  ground: 'Caught on the ground',
  landing: 'Caught landing',
  dodging: 'Read their dodge',
  throw: 'Throw hit',
}

function situationWin(situation: Situation, moments: StoryMoment[]): Finding {
  const openers = moments.flatMap(({ hits }) => hits.slice(0, 1))

  return {
    key: `won-${situation}`,
    title: titles[situation],
    count: moments.length,
    damage: damageOf(moments),
    note: null,
    koDamage: null,
    moves: countMoves(openers),
    moments: hardestFirst(moments),
    caption: 'theirs',
  }
}

function situationWins(story: MatchStory, slot: number): Finding[] {
  const bySituation = new Map<Situation, StoryMoment[]>()

  for (const moment of momentsWonBy(story, slot)) {
    if (moment.lead) {
      const situation = situationOf(moment.lead)

      bySituation.set(situation, [...(bySituation.get(situation) ?? []), moment])
    }
  }

  return [...bySituation].map(([situation, moments]) => situationWin(situation, moments))
}

function isTakenBy({ killer, victim, isByTeammate }: StoryKo, slot: number): boolean {
  return killer === slot && victim !== slot && !isByTeammate
}

// a timed match has no stocks
function takenTitle(story: MatchStory, count: number): string {
  if (isTimed(story)) {
    return count > 1 ? 'KOs' : 'KO'
  }

  return count > 1 ? 'Stocks taken' : 'Stock taken'
}

// every stock they took, also one that went too long after the last hit for an opening to be credited with it, beside
// how many chances there were
function koWins(story: MatchStory, slot: number): Finding[] {
  const taken = story.moments.filter(({ ko }) => ko !== null && isTakenBy(ko, slot))
  const chances = killChancesOf(story, slot).all.length

  if (taken.length === 0) {
    return []
  }

  const win: Finding = {
    key: 'kos',
    title: takenTitle(story, taken.length),
    count: taken.length,
    damage: damageOf(taken),
    note: chances > 0 ? `${countOpenings(chances)} on an enemy in the red` : null,
    koDamage: null,
    moves: countMoves(taken.flatMap(({ ko }) => (ko ? killingHitsOf(ko).slice(-1) : []))),
    moments: hardestFirst(taken),
    caption: 'theirs',
  }

  return [win]
}

// how a player got in, by what the enemy was doing, the way that gave the most first. the stocks they took come last,
// as their openings are in the ways above too
export function readWins(story: MatchStory, slot: number): Finding[] {
  return [...rankFindings(situationWins(story, slot)), ...koWins(story, slot)]
}
