import type { Lead, MatchInsights, PunishCause, SummaryPlayer } from '@brawltome/contracts'
import { comparePlayers } from '../review/lane-players'
import { moveCode } from '../review/move-notation'

export type StoryHit = { code: string; weapon: string; damage: number; offsetMs: number; isTrue: boolean }

// one opening: the first hit and every hit that followed it
export type StoryOpening = {
  index: number
  attacker: number
  target: number
  startMs: number
  endMs: number
  damage: number
  cause: PunishCause
  isKo: boolean
  // the target's damage before the first hit
  damageFrom: number
  hits: StoryHit[]
}

export type StoryKo = {
  timeMs: number
  victim: number
  killer: number | null
  isByTeammate: boolean
  damage: number
  // the move's code, or sd when nobody is credited
  code: string
  weapon: string | null
  opening: StoryOpening | null
  // when the killing hit landed, where the flight to the blast line is drawn from
  flightFromMs: number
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

// a flight with no hit behind it still shows the fall
const fallShownMs = 1500
// a hit longer ago than this didn't send them out
const longestFlightMs = 6000

function readOpenings(insights: Insights): StoryOpening[] {
  return insights.punishes.map((punish, index) => ({
    index,
    attacker: punish.attacker,
    target: punish.target,
    startMs: punish.startMs,
    endMs: punish.endMs,
    damage: punish.damage,
    cause: punish.cause,
    isKo: punish.isKo,
    damageFrom: punish.targetDamageFrom,
    hits: punish.hits.map((hit) => ({
      code: moveCode(hit.move),
      weapon: hit.weapon,
      damage: hit.damage,
      offsetMs: hit.offsetMs,
      isTrue: hit.isTrue,
    })),
  }))
}

// the last hit the player took before going out, whether or not an opening is credited with the KO
function killingHitMs(insights: Insights, victim: number, koMs: number): number | null {
  const last = insights.stage.marks.hits.findLast((hit) => hit.target === victim && hit.timeMs <= koMs)

  return last && koMs - last.timeMs <= longestFlightMs ? last.timeMs : null
}

function readKos(insights: Insights, openings: StoryOpening[]): StoryKo[] {
  return insights.knockouts.map((knockout) => ({
    timeMs: knockout.timeMs,
    victim: knockout.victim,
    killer: knockout.killer,
    isByTeammate: knockout.isByTeammate,
    damage: knockout.damage,
    code: knockout.move ? moveCode(knockout.move) : 'sd',
    weapon: knockout.weapon,
    opening: knockout.punishIndex === null ? null : (openings[knockout.punishIndex] ?? null),
    flightFromMs:
      killingHitMs(insights, knockout.victim, knockout.timeMs) ?? Math.max(knockout.timeMs - fallShownMs, 0),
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

// winners first, as everywhere on the match page
export function readMatchStory(insights: MatchInsights): MatchStory {
  const players = [...insights.summary.players].sort(comparePlayers)
  const openings = readOpenings(insights.insights)
  const kos = readKos(insights.insights, openings)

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
export function killingHitsOf(ko: StoryKo): StoryHit[] {
  return ko.opening?.hits ?? [{ code: ko.code, weapon: ko.weapon ?? '', damage: 0, offsetMs: 0, isTrue: false }]
}
