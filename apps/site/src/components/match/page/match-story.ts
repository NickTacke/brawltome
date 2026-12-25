import type { Knockout, Lead, MatchInsights, PunishCause, Stock, SummaryPlayer } from '@brawltome/contracts'
import { placedSidesOf } from '../places'
import { insightCode } from './replay/cast-code'
import type { TeamHit } from './replay/team-hits'

export type StoryHit = {
  code: string
  // the insights' name, which still tells the hits of a greatsword string apart when their codes are the same
  move?: string
  weapon: string
  damage: number
  offsetMs: number
  isTrue: boolean
}

// one opening: the first hit and every hit that followed it
export type StoryOpening = {
  index: number
  attacker: number
  target: number
  startMs: number
  endMs: number
  damage: number
  cause: PunishCause
  // the replay's step of the first hit, which the insights know an opening by
  startStep: number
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
  // the move's code, or sd when nobody is credited. null while it isn't known: a teammate's move is only in the replay
  code: string | null
  weapon: string | null
  // the opening whose last hit sent them out, however long the way to the blast line took
  opening: StoryOpening | null
  // the killer's last opening on that stock, whether it took it or not; null for a fall or a KO by a teammate
  lastOpening: StoryOpening | null
  // when the killing hit landed, where the flight to the blast line is drawn from
  flightFromMs: number
}

// a stop on the way through the match, in the order they happened: an opening with everything it led to, or a KO that no
// opening led to
export type StoryMoment = {
  index: number
  key: string
  // the first hit, or for a KO without an opening the hit that took the stock, or the end of a fall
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

export type StorySide = { side: number; place: number; players: SummaryPlayer[]; isWinner: boolean }

export type MatchStory = {
  durationMs: number
  players: SummaryPlayer[]
  sides: StorySide[]
  openings: StoryOpening[]
  kos: StoryKo[]
  // every life of everybody
  stocks: Stock[]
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
    startStep: punish.startStep,
    damageFrom: punish.targetDamageFrom,
    hits: punish.hits.map((hit) => ({
      code: insightCode(hit.move, hit.weapon),
      move: hit.move,
      weapon: hit.weapon,
      damage: hit.damage,
      offsetMs: hit.offsetMs,
      isTrue: hit.isTrue,
    })),
  }))
}

type TeamKo = Pick<Knockout, 'killer' | 'victim' | 'timeMs' | 'isByTeammate'>

// the insights leave team hits out, so what a teammate went out by is read from the replay's
export function teamHitBefore({ killer, victim, timeMs, isByTeammate }: TeamKo, teamHits: TeamHit[]): TeamHit | null {
  const isKilling = (hit: TeamHit) => hit.attacker === killer && hit.target === victim && hit.timeMs <= timeMs

  return isByTeammate ? (teamHits.findLast(isKilling) ?? null) : null
}

type KillingMove = { code: string | null; weapon: string | null }

function killingMoveOf({ killer, victim, move, weapon }: Knockout, teamHit: TeamHit | null): KillingMove {
  if (isFall({ killer, victim })) {
    return { code: 'SD', weapon: null }
  }

  return move
    ? { code: insightCode(move, weapon ?? ''), weapon }
    : { code: teamHit?.code ?? null, weapon: teamHit?.weapon ?? null }
}

function enemyHitBefore({ victim, timeMs }: Knockout, insights: Insights) {
  return insights.stage.marks.hits.findLast((hit) => hit.target === victim && hit.timeMs <= timeMs)
}

// the last hit the player took before going out, whether or not an opening is credited with the KO. a KO by a teammate
// comes from their hit, not from an enemy's before it
function flightStartOf(knockout: Knockout, teamHit: TeamHit | null, insights: Insights): number {
  const { timeMs, isByTeammate } = knockout
  const last = isByTeammate ? teamHit : enemyHitBefore(knockout, insights)

  return last && timeMs - last.timeMs <= longestFlightMs ? last.timeMs : Math.max(timeMs - fallShownMs, 0)
}

// the killer's last opening on the stock, which began after the victim's KO before this one
function lastOpeningOf({ killer, victim, timeMs }: Knockout, insights: Insights, openings: StoryOpening[]) {
  const before = insights.knockouts.findLast((other) => other.victim === victim && other.timeMs < timeMs)
  const bornMs = before?.timeMs ?? 0

  const last = openings.findLast(
    ({ attacker, target, startMs }) =>
      attacker === killer && target === victim && startMs >= bornMs && startMs <= timeMs,
  )

  return last ?? null
}

// the insights' hits lie on the replay's steps, which are 16 ms apart
const sameHitMs = 40

// the insights credit no opening with a KO that came a while after its last hit, though that hit sent them out
function hasTaken({ startMs, hits }: StoryOpening, knockout: Knockout, insights: Insights): boolean {
  const last = hits.at(-1)
  const killing = enemyHitBefore(knockout, insights)

  return last !== undefined && killing !== undefined && Math.abs(startMs + last.offsetMs - killing.timeMs) < sameHitMs
}

function readKos(insights: Insights, openings: StoryOpening[], teamHits: TeamHit[]): StoryKo[] {
  return insights.knockouts.map((knockout) => {
    const teamHit = teamHitBefore(knockout, teamHits)
    const credited = knockout.punishIndex === null ? null : (openings[knockout.punishIndex] ?? null)
    const lastOpening = credited ?? lastOpeningOf(knockout, insights, openings)
    const isByLast = lastOpening !== null && hasTaken(lastOpening, knockout, insights)

    return {
      timeMs: knockout.timeMs,
      victim: knockout.victim,
      killer: knockout.killer,
      isByTeammate: knockout.isByTeammate,
      damage: knockout.damage,
      ...killingMoveOf(knockout, teamHit),
      opening: credited ?? (isByLast ? lastOpening : null),
      lastOpening,
      flightFromMs: flightStartOf(knockout, teamHit, insights),
    }
  })
}

// the hit that took the stock, or the end of a fall
function startOfKo(ko: StoryKo): number {
  return isFall(ko) ? haltOfFall(ko) : ko.flightFromMs
}

function readMoments(insights: Insights, openings: StoryOpening[], kos: StoryKo[]): StoryMoment[] {
  const moments = insights.moments.flatMap((moment) => {
    const opening = openings.find((entry) => `punish-${entry.index}` === moment.key) ?? null

    const ko = opening
      ? kos.find((entry) => entry.opening === opening)
      : kos.find((entry) => entry.victim === moment.victim && entry.timeMs === moment.knockout?.timeMs)

    // its opening says it
    if (!opening && ko?.opening) {
      return []
    }

    return {
      key: moment.key,
      startMs: opening || !ko ? moment.timeMs : startOfKo(ko),
      endMs: ko?.timeMs ?? opening?.endMs ?? moment.endMs,
      attacker: moment.attacker,
      victim: moment.victim,
      damage: moment.damage,
      hits: opening?.hits ?? [],
      ko: ko ?? null,
      lead: moment.lead,
    }
  })

  return moments.toSorted((left, right) => left.startMs - right.startMs).map((moment, index) => ({ ...moment, index }))
}

function readSides(summary: MatchInsights['summary']): StorySide[] {
  return placedSidesOf(summary).map((placed) => ({
    ...placed,
    isWinner: placed.players.some((player) => player.isWinner),
  }))
}

// the sides by place, as everywhere on the match page. the team hits come with the replay, a little after the rest
export function readMatchStory(insights: MatchInsights, teamHits: TeamHit[] = []): MatchStory {
  const sides = readSides(insights.summary)
  const openings = readOpenings(insights.insights)
  const kos = readKos(insights.insights, openings, teamHits)

  return {
    durationMs: insights.summary.durationMs,
    players: sides.flatMap(({ players }) => players),
    sides,
    openings,
    kos,
    stocks: insights.insights.players.flatMap(({ stocks }) => stocks),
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

// what a moment is told by: its hits, or the one that took the stock when it has none
export function saidHitsOf({ hits, ko }: StoryMoment): StoryHit[] {
  return hits.length > 0 || !ko ? hits : killingHitsOf(ko)
}

// nobody took the stock
export function isFall({ killer, victim }: Pick<StoryKo, 'killer' | 'victim'>): boolean {
  return killer === null || killer === victim
}

// a player is gone from the picture at their KO, and a stop comes 60 ms after what it is about
const lastSeenMs = 80

// where the replay halts for a fall: on the last of the player before the KO
export function haltOfFall({ timeMs }: Pick<StoryKo, 'timeMs'>): number {
  return timeMs - lastSeenMs
}

// the KO an opening led to. one long after its last hit counts too, as nothing else took the stock
export function koAfter({ kos }: MatchStory, { index }: StoryOpening): StoryKo | null {
  return kos.find(({ lastOpening }) => lastOpening?.index === index) ?? null
}
