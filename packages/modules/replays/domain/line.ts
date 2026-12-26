import { createHash } from 'node:crypto'
import { z } from 'zod'
import { seriesOf } from './line-timeline'

// reads the one JSON line bh-native prints per replay; only what the tables keep is checked here. the timeline
// stays opaque: it goes to the object store whole, and the stats computed from it come later

export class UnknownFormatError extends Error {}

const SUPPORTED_FORMAT = 1

const errorLineSchema = z.object({ exit: z.number().int().positive() })

const named = z.object({ id: z.number().int(), name: z.string() })

const okLineSchema = z.object({
  exit: z.literal(0),
  patch: z.string().min(1).max(16),
  format: z.number().int(),
  stats: z.record(z.string(), z.unknown()).and(z.object({ GameDuration: z.number().nonnegative() })),
  match: z.object({
    map: named,
    rules: z.object({
      mode: named,
      queue: z.string().nullable().optional(),
      isRanked: z.boolean(),
      isCustom: z.boolean(),
      hasTeams: z.boolean(),
      hasTeamDamage: z.boolean(),
      stocks: z.number().int().nullable().optional(),
    }),
    players: z
      .array(
        z.object({
          slot: z.number().int().min(1),
          brawlhallaId: z.number().int(),
          name: z.string(),
          team: z.number().int(),
          legend: named,
        }),
      )
      .min(1),
  }),
  timeline: z
    .object({
      events: z.array(z.object({ step: z.number(), type: z.string() }).loose()),
      state: z.unknown().optional(),
    })
    .loose()
    .optional(),
  reliability: z.object({
    isReliable: z.boolean(),
    checks: z.array(z.object({ name: z.string(), passed: z.boolean() }).loose()),
    unchecked: z.array(z.string()).optional(),
  }),
})

type OkLine = z.infer<typeof okLineSchema>

// the game's own counters per player, under its own names
const playerStatsSchema = z
  .object({
    DamageDealt: z.number(),
    DamageTaken: z.number(),
    KOs: z.number().int(),
    Deaths: z.number().int(),
    Suicides: z.number().int(),
    TeamKOs: z.number().int().optional(),
    Clashes: z.number().int(),
    TotalDodges: z.number().int(),
    AirDodges: z.number().int(),
    TotalJumps: z.number().int(),
    AirJumps: z.number().int(),
    Dashes: z.number().int(),
    DashJumps: z.number().int(),
    TimeInAir: z.number().int(),
    TimeOnGround: z.number().int(),
    TimeOnWall: z.number().int(),
    // only a timed match's dump has one
    Score: z.number().int().optional(),
  })
  .loose()

const loadoutSchema = z.object({ Loadout: z.object({ SkinID: z.number().int() }) })

// a player's stocks over the match, by the game's own count
const stocksSchema = z.object({ stocks: seriesOf(z.number().int()) })

const stateSchema = z.record(z.string(), z.unknown())

// keys in a player's dump that are not weapons
const notWeapons = new Set(['Loadout', 'Sequence'])

export type LinePlayer = {
  slot: number
  brawlhallaId: number
  name: string
  team: number
  legendId: number
  legendName: string
  // null when the dump doesn't say
  skinId: number | null
  damageDealt: number
  damageTaken: number
  kos: number
  deaths: number
  suicides: number
  teamKos: number
  clashes: number
  dodges: number
  airDodges: number
  jumps: number
  airJumps: number
  dashes: number
  dashJumps: number
  timeInAirMs: number
  timeOnGroundMs: number
  timeOnWallMs: number
  // null for a stock match, which the game doesn't score
  score: number | null
  // null without a timeline
  startingStocks: number | null
  weapons: Record<string, Record<string, number>>
}

export type LineMatch = {
  mapId: number
  mapName: string
  modeName: string
  queue: string | null
  isRanked: boolean
  isCustom: boolean
  hasTeams: boolean
  hasTeamDamage: boolean
  stocks: number | null
  durationMs: number
  firstKoStep: number | null
}

// a game whose sides were matched, which the replay api's matches on BrawlTome are. whatever isn't ranked is unranked to
// players, also what the game calls `other`: free for all, 3v3 and the brawl of the week
export function isMatchmade(match: Pick<LineMatch, 'isCustom'>): boolean {
  return !match.isCustom
}

export type FailedLine = { played: false; exit: number }

export type PlayedLine = {
  played: true
  exit: 0
  patch: string
  format: 1
  match: LineMatch
  players: LinePlayer[]
  // older builds of bh-native recorded no timeline for a custom room, so such a match has stats but nothing to draw
  hasTimeline: boolean
  reliability: { isReliable: boolean; failedChecks: string[]; unchecked: string[] }
}

export type ParsedLine = FailedLine | PlayedLine

// throws UnknownFormatError for a line shape this code doesn't know, and a zod error for a malformed one
export function parseReplayLine(json: string): ParsedLine {
  return readReplayLine(JSON.parse(json))
}

// for a line that is parsed already, such as a stored one
export function readReplayLine(raw: unknown): ParsedLine {
  const failed = errorLineSchema.safeParse(raw)

  if (failed.success) {
    return { played: false, exit: failed.data.exit }
  }

  const format = typeof raw === 'object' && raw !== null && 'format' in raw ? raw.format : undefined

  if (format !== SUPPORTED_FORMAT) {
    throw new UnknownFormatError(`replay line format ${String(format)} isn't supported`)
  }

  const line = okLineSchema.parse(raw)

  return {
    played: true,
    exit: 0,
    patch: line.patch,
    format: SUPPORTED_FORMAT,
    match: toMatch(line),
    players: line.match.players.map((player) => toPlayer(line, player)),
    hasTimeline: line.timeline !== undefined,
    reliability: {
      isReliable: line.reliability.isReliable,
      failedChecks: line.reliability.checks.filter((check) => !check.passed).map((check) => check.name),
      unchecked: line.reliability.unchecked ?? [],
    },
  }
}

function toMatch(line: OkLine): LineMatch {
  const firstKo = line.timeline?.events.find((event) => event.type === 'ko')

  return {
    mapId: line.match.map.id,
    mapName: line.match.map.name,
    modeName: line.match.rules.mode.name,
    queue: line.match.rules.queue ?? null,
    isRanked: line.match.rules.isRanked,
    isCustom: line.match.rules.isCustom,
    hasTeams: line.match.rules.hasTeams,
    hasTeamDamage: line.match.rules.hasTeamDamage,
    stocks: line.match.rules.stocks ?? null,
    durationMs: line.stats.GameDuration,
    firstKoStep: firstKo?.step ?? null,
  }
}

function startingStocksOf(line: OkLine, slot: number): number | null {
  const state = stateSchema.safeParse(line.timeline?.state).data?.[slot]
  const stocks = stocksSchema.safeParse(state).data?.stocks ?? []

  return stocks[0]?.[1] ?? null
}

function toPlayer(line: OkLine, player: OkLine['match']['players'][number]): LinePlayer {
  const dump = line.stats[`Player${player.slot}`]
  const stats = playerStatsSchema.parse(dump)

  return {
    slot: player.slot,
    brawlhallaId: player.brawlhallaId,
    name: player.name,
    team: player.team,
    legendId: player.legend.id,
    legendName: player.legend.name,
    skinId: loadoutSchema.safeParse(dump).data?.Loadout.SkinID ?? null,
    damageDealt: stats.DamageDealt,
    damageTaken: stats.DamageTaken,
    kos: stats.KOs,
    deaths: stats.Deaths,
    suicides: stats.Suicides,
    teamKos: stats.TeamKOs ?? 0,
    clashes: stats.Clashes,
    dodges: stats.TotalDodges,
    airDodges: stats.AirDodges,
    jumps: stats.TotalJumps,
    airJumps: stats.AirJumps,
    dashes: stats.Dashes,
    dashJumps: stats.DashJumps,
    timeInAirMs: stats.TimeInAir,
    timeOnGroundMs: stats.TimeOnGround,
    timeOnWallMs: stats.TimeOnWall,
    score: stats.Score ?? null,
    startingStocks: startingStocksOf(line, player.slot),
    weapons: weaponsOf(stats),
  }
}

function weaponsOf(stats: Record<string, unknown>): Record<string, Record<string, number>> {
  const weapons: Record<string, Record<string, number>> = {}

  for (const [key, value] of Object.entries(stats)) {
    if (notWeapons.has(key) || !value || typeof value !== 'object' || Array.isArray(value)) {
      continue
    }

    weapons[key] = Object.fromEntries(
      Object.entries(value).filter((entry): entry is [string, number] => typeof entry[1] === 'number'),
    )
  }

  return weapons
}

// what two players' recordings of one match should share. not proven on a real pair yet, so it's only stored to
// find duplicates later, never to merge
export function candidateKey(line: PlayedLine): string {
  const players = line.players.map((player) => player.brawlhallaId).sort((a, b) => a - b)
  const parts = [players.join(','), line.match.mapId, line.match.durationMs, line.match.firstKoStep ?? '']

  return createHash('sha256').update(parts.join('|')).digest('hex')
}
