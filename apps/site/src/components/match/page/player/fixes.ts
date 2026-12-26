import type { SummaryPlayer } from '@brawltome/contracts'
import { ADVANTAGE_STOCK_DAMAGE, EARLY_KO_DAMAGE } from '@brawltome/contracts/match-insights-rules'
import { isTimed } from '../../places'
import { weaponMoveCode } from '../../review/move-notation'
import type { MatchStory, StoryHit, StoryKo, StoryMoment } from '../match-story'
import type { CountedMove, Finding } from './finding'
import { countMoves, rankFindings } from './finding'
import { killChancesOf } from './kill-chances'
import { countOpenings, damageOf, hardestFirst, momentsLostBy } from './own-moments'
import type { Situation } from './situation'
import { situationOf } from './situation'

// once says nothing about a habit
const fewestTimes = 2

const titles: Record<Situation, string> = {
  attacking: 'Hit while attacking',
  air: 'Hit in the air',
  ground: 'Hit on the ground',
  landing: 'Hit on landing',
  dodging: 'Dodge read',
  throw: 'Hit by a throw',
}

// what a player did just before being hit in the open, when it happened more than once
const movements: Array<{ action: string; words: string }> = [
  { action: 'jumped', words: 'after a jump' },
  { action: 'dashed', words: 'after a dash' },
]

function movementNote(moments: StoryMoment[]): string | null {
  const counted = movements.map(({ action, words }) => ({
    words,
    count: moments.filter(({ lead }) => lead?.action === action).length,
  }))

  const [most] = counted.toSorted((left, right) => right.count - left.count)

  return most && most.count >= fewestTimes ? `${most.count} ${most.words}` : null
}

// the lead names a move as `Rocket Lance side air`: the weapon as players call it, then the move
export function moveOf(action: string, { weapons }: SummaryPlayer): StoryHit {
  const lowered = action.toLowerCase()
  const held = weapons.find(({ label }) => lowered.startsWith(`${label.toLowerCase()} `))
  const code = weaponMoveCode(action).split(' ').at(-1) ?? lowered

  return { code, weapon: held?.weapon ?? '', damage: 0, offsetMs: 0, isTrue: false }
}

function punishedMoves(moments: StoryMoment[], player: SummaryPlayer): CountedMove[] {
  const moves = moments.flatMap(({ lead }) => (lead?.action ? [moveOf(lead.action, player)] : []))

  return countMoves(moves).filter(({ count }) => count >= fewestTimes)
}

// how often a player dodged at all, beside the dodges that were read
function dodgeNote({ dodges }: SummaryPlayer): string | null {
  return dodges > 0 ? `of ${dodges} dodges` : null
}

function noteOf(situation: Situation, moments: StoryMoment[], player: SummaryPlayer): string | null {
  if (situation === 'dodging') {
    return dodgeNote(player)
  }

  return situation === 'air' || situation === 'ground' ? movementNote(moments) : null
}

function situationFix(situation: Situation, moments: StoryMoment[], player: SummaryPlayer): Finding {
  return {
    key: `lost-${situation}`,
    title: titles[situation],
    count: moments.length,
    damage: damageOf(moments),
    isCountedElsewhere: false,
    note: noteOf(situation, moments, player),
    koDamage: null,
    moves: situation === 'attacking' ? punishedMoves(moments, player) : [],
    moments: hardestFirst(moments),
    caption: 'own',
  }
}

// every way a player was opened up. one that happened once is listed too, so that no opening goes missing
function situationFixes(story: MatchStory, player: SummaryPlayer): Finding[] {
  const bySituation = new Map<Situation, StoryMoment[]>()

  for (const moment of momentsLostBy(story, player.slot)) {
    if (moment.lead) {
      const situation = situationOf(moment.lead)

      bySituation.set(situation, [...(bySituation.get(situation) ?? []), moment])
    }
  }

  return [...bySituation].map(([situation, moments]) => situationFix(situation, moments, player))
}

function isEarly({ damage, isByTeammate }: StoryKo): boolean {
  return damage < EARLY_KO_DAMAGE && !isByTeammate
}

function earlyTitle(story: MatchStory, { killer, victim }: StoryKo): string {
  if (killer === null || killer === victim) {
    return 'Fell out early'
  }

  return isTimed(story) ? 'KO’d early' : 'Stock lost early'
}

// a stock that went early costs the damage it still had in it
function earlyStockFixes(story: MatchStory, slot: number): Finding[] {
  const early = story.kos.filter((ko) => ko.victim === slot && isEarly(ko))

  return early.map((ko) => ({
    key: `early-${ko.timeMs}`,
    title: earlyTitle(story, ko),
    count: 1,
    damage: ADVANTAGE_STOCK_DAMAGE - ko.damage,
    isCountedElsewhere: true,
    note: null,
    koDamage: ko.damage,
    moves: [],
    moments: story.moments.filter((moment) => moment.ko === ko),
    caption: 'own' as const,
  }))
}

// openings on an enemy in the red that took no stock
function missedKillFixes(story: MatchStory, slot: number): Finding[] {
  const { all, missed } = killChancesOf(story, slot)

  if (missed.length < fewestTimes) {
    return []
  }

  const fix: Finding = {
    key: 'kills',
    title: 'Kill chance missed',
    count: missed.length,
    damage: damageOf(missed),
    isCountedElsewhere: true,
    note: `of ${countOpenings(all.length)} on an enemy in the red`,
    koDamage: null,
    moves: [],
    moments: hardestFirst(missed),
    caption: 'enemy-damage',
  }

  return [fix]
}

// what cost a player, the costliest first
export function readFixes(story: MatchStory, player: SummaryPlayer): Finding[] {
  return rankFindings([
    ...situationFixes(story, player),
    ...earlyStockFixes(story, player.slot),
    ...missedKillFixes(story, player.slot),
  ])
}
