import type { SummaryPlayer } from '@brawltome/contracts'
import { ADVANTAGE_STOCK_DAMAGE, EARLY_KO_DAMAGE } from '@brawltome/contracts/match-insights-rules'
import { formatDamage } from '../../match-format'
import { weaponMoveCode } from '../../review/move-notation'
import type { MatchStory, StoryHit, StoryKo, StoryMoment } from '../match-story'
import { koAfter } from '../match-story'
import { damageOf, hardestFirst, momentsLostBy, momentsWonBy } from './own-moments'
import type { Situation } from './situation'
import { situationOf } from './situation'

// one of the player's own moves that got them hit more than once, and how often
export type PunishedMove = { hit: StoryHit; count: number }

// one thing that cost a player damage or a stock, with every time it did
export type Fix = {
  key: string
  title: string
  count: number
  // in damage, what the fixes are ranked by
  cost: number
  // what is said under its title, when there is more to say
  note: string | null
  // the damage a stock went at, for one that went early
  koDamage: number | null
  moves: PunishedMove[]
  // the worst first
  moments: StoryMoment[]
  // whether the player dealt the hits in them, as for a missed kill, or took them
  isDealt: boolean
}

const fixesShown = 4
// once says nothing about a habit
const fewestTimes = 2
// from here on the game draws a player's damage in red, and a strong hit takes the stock
const redFromDamage = 150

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
function moveOf(action: string, { weapons }: SummaryPlayer): StoryHit {
  const lowered = action.toLowerCase()
  const held = weapons.find(({ label }) => lowered.startsWith(`${label.toLowerCase()} `))
  const code = weaponMoveCode(action).split(' ').at(-1) ?? lowered

  return { code, weapon: held?.weapon ?? '', damage: 0, offsetMs: 0, isTrue: false }
}

function punishedMoves(moments: StoryMoment[], player: SummaryPlayer): PunishedMove[] {
  const moves: PunishedMove[] = []

  for (const { lead } of moments) {
    if (!lead?.action) {
      continue
    }

    const hit = moveOf(lead.action, player)
    const known = moves.find((move) => move.hit.code === hit.code && move.hit.weapon === hit.weapon)

    if (known) {
      known.count += 1
    } else {
      moves.push({ hit, count: 1 })
    }
  }

  return moves.filter(({ count }) => count >= fewestTimes).toSorted((left, right) => right.count - left.count)
}

function situationFix(situation: Situation, moments: StoryMoment[], player: SummaryPlayer): Fix {
  const cost = damageOf(moments)
  const isOpen = situation === 'air' || situation === 'ground'
  const movement = isOpen ? movementNote(moments) : null

  return {
    key: situation,
    title: titles[situation],
    count: moments.length,
    cost,
    note: [`${formatDamage(cost)} damage`, movement].filter(Boolean).join(', '),
    koDamage: null,
    moves: situation === 'attacking' ? punishedMoves(moments, player) : [],
    moments: hardestFirst(moments),
    isDealt: false,
  }
}

function situationFixes(story: MatchStory, player: SummaryPlayer): Fix[] {
  const bySituation = new Map<Situation, StoryMoment[]>()

  for (const moment of momentsLostBy(story, player.slot)) {
    if (moment.lead) {
      const situation = situationOf(moment.lead)

      bySituation.set(situation, [...(bySituation.get(situation) ?? []), moment])
    }
  }

  return [...bySituation]
    .filter(([, moments]) => moments.length >= fewestTimes)
    .map(([situation, moments]) => situationFix(situation, moments, player))
}

function isEarly({ damage, isByTeammate }: StoryKo): boolean {
  return damage < EARLY_KO_DAMAGE && !isByTeammate
}

// a stock that went early costs the damage it still had in it
function earlyStockFixes(story: MatchStory, slot: number): Fix[] {
  const early = story.kos.filter((ko) => ko.victim === slot && isEarly(ko))

  return early.map((ko) => ({
    key: `early-${ko.timeMs}`,
    title: ko.killer === null || ko.killer === slot ? 'Fell out early' : 'Stock lost early',
    count: 1,
    cost: ADVANTAGE_STOCK_DAMAGE - ko.damage,
    note: null,
    koDamage: ko.damage,
    moves: [],
    moments: story.moments.filter((moment) => moment.ko === ko),
    isDealt: false,
  }))
}

// openings on an enemy in the red that took no stock
function missedKillFixes(story: MatchStory, slot: number): Fix[] {
  const chances = momentsWonBy(story, slot).filter((moment) => {
    const opening = story.openings.find(({ index }) => `punish-${index}` === moment.key)

    return opening !== undefined && opening.damageFrom >= redFromDamage
  })

  const missed = chances.filter((moment) => {
    const opening = story.openings.find(({ index }) => `punish-${index}` === moment.key)

    return moment.ko === null && (!opening || koAfter(story, opening) === null)
  })

  if (missed.length < fewestTimes) {
    return []
  }

  const fix = {
    key: 'kills',
    title: 'Kill chance missed',
    count: missed.length,
    cost: damageOf(missed),
    note: `of ${chances.length} openings on an enemy in the red`,
    koDamage: null,
    moves: [],
    moments: hardestFirst(missed),
    isDealt: true,
  }

  return [fix]
}

// what cost a player the most, the costliest first
export function readFixes(story: MatchStory, player: SummaryPlayer): Fix[] {
  const fixes = [
    ...situationFixes(story, player),
    ...earlyStockFixes(story, player.slot),
    ...missedKillFixes(story, player.slot),
  ]

  return fixes.toSorted((left, right) => right.cost - left.cost).slice(0, fixesShown)
}
