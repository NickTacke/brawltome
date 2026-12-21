import type { Knockout, Lead, MatchInsights, SummaryPlayer } from '@brawltome/contracts'
import { comparePlayers } from '../review/lane-players'
import { insightCode } from './replay/cast-code'
import type { TeamHit } from './replay/team-hits'

export type StoryHit = { code: string; weapon: string; damage: number; offsetMs: number; isTrue: boolean }

// one opening: the first hit and every hit that followed it
export type StoryOpening = {
  index: number
  attacker: number
  target: number
  startMs: number
  endMs: number
  damage: number
  hits: StoryHit[]
}

export type StoryKo = {
  timeMs: number
  victim: number
  killer: number | null
  damage: number
  // the move's code, or sd when nobody is credited. null while it isn't known: a teammate's move is only in the replay
  code: string | null
  weapon: string | null
  opening: StoryOpening | null
}

// a stop on the way through the match, in the order they happened: an opening with everything it led to, or a KO no
// opening is credited with
export type StoryMoment = {
  index: number
  key: string
  // the first hit, or the KO without one
  startMs: number
  // the last hit, or the KO it led to
  endMs: number
  attacker: number | null
  victim: number
  damage: number
  hits: StoryHit[]
  ko: StoryKo | null
  // what the victim was doing before the first hit
  lead: Lead | null
}

export type StorySide = { side: number; players: SummaryPlayer[]; isWinner: boolean }

export type MatchStory = {
  durationMs: number
  players: SummaryPlayer[]
  sides: StorySide[]
  openings: StoryOpening[]
  kos: StoryKo[]
  moments: StoryMoment[]
}

type Insights = MatchInsights['insights']

function readOpenings(insights: Insights): StoryOpening[] {
  return insights.punishes.map((punish, index) => ({
    index,
    attacker: punish.attacker,
    target: punish.target,
    startMs: punish.startMs,
    endMs: punish.endMs,
    damage: punish.damage,
    hits: punish.hits.map((hit) => ({
      code: insightCode(hit.move),
      weapon: hit.weapon,
      damage: hit.damage,
      offsetMs: hit.offsetMs,
      isTrue: hit.isTrue,
    })),
  }))
}

type KillingMove = { code: string | null; weapon: string | null }

// the insights leave team hits out, so a teammate's move is read from the replay's
function killingMoveOf(knockout: Knockout, teamHits: TeamHit[]): KillingMove {
  const { killer, victim, timeMs, move, weapon } = knockout

  if (killer === null || killer === victim) {
    return { code: 'sd', weapon: null }
  }

  if (move) {
    return { code: insightCode(move), weapon }
  }

  const hit = teamHits.findLast(
    (entry) => entry.attacker === killer && entry.target === victim && entry.timeMs <= timeMs,
  )

  return { code: hit?.code ?? null, weapon: hit?.weapon ?? null }
}

function readKos(insights: Insights, openings: StoryOpening[], teamHits: TeamHit[]): StoryKo[] {
  return insights.knockouts.map((knockout) => ({
    timeMs: knockout.timeMs,
    victim: knockout.victim,
    killer: knockout.killer,
    damage: knockout.damage,
    ...killingMoveOf(knockout, teamHits),
    opening: knockout.punishIndex === null ? null : (openings[knockout.punishIndex] ?? null),
  }))
}

function readMoments(insights: Insights, openings: StoryOpening[], kos: StoryKo[]): StoryMoment[] {
  return insights.moments.map((moment, index) => {
    const opening = openings.find((entry) => `punish-${entry.index}` === moment.key) ?? null

    const ko = opening
      ? kos.find((entry) => entry.opening === opening)
      : kos.find((entry) => entry.victim === moment.victim && entry.timeMs === moment.knockout?.timeMs)

    return {
      index,
      key: moment.key,
      startMs: moment.timeMs,
      endMs: ko?.timeMs ?? opening?.endMs ?? moment.endMs,
      attacker: moment.attacker,
      victim: moment.victim,
      damage: moment.damage,
      hits: opening?.hits ?? [],
      ko: ko ?? null,
      lead: moment.lead,
    }
  })
}

function readSides(players: SummaryPlayer[]): StorySide[] {
  const sides = [...new Set(players.map((player) => player.side))]

  return sides.map((side) => {
    const ofSide = players.filter((player) => player.side === side)

    return { side, players: ofSide, isWinner: ofSide.some((player) => player.isWinner) }
  })
}

// winners first, as everywhere on the match page. the team hits come with the replay, a little after the rest
export function readMatchStory(insights: MatchInsights, teamHits: TeamHit[] = []): MatchStory {
  const players = [...insights.summary.players].sort(comparePlayers)
  const openings = readOpenings(insights.insights)
  const kos = readKos(insights.insights, openings, teamHits)

  return {
    durationMs: insights.summary.durationMs,
    players,
    sides: readSides(players),
    openings,
    kos,
    moments: readMoments(insights.insights, openings, kos),
  }
}

// the string that took a stock, or the one move when no opening is credited with it
export function killingHitsOf({ opening, code, weapon }: StoryKo): StoryHit[] {
  if (opening) {
    return opening.hits
  }

  return code === null ? [] : [{ code, weapon: weapon ?? '', damage: 0, offsetMs: 0, isTrue: false }]
}
