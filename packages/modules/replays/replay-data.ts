import { REPLAY_DATA_VERSION, type ReplayDataContract, replayEventSchema, replayEventTypes } from '@brawltome/contracts'
import { isRealWeapon } from '@brawltome/match-insights'
import { z } from 'zod'
import { findStoredLine } from './extracts'
import { replayDataKey } from './keys'
import { type PlayedLine, readReplayLine } from './line'
import type { ReplaysDeps } from './model'
import { gzipJson, readStoredLine } from './stored-json'

// the replay api's data for one replay, trimmed from its line. only what the schemas below name is kept: no looks,
// animations, game objects or inputs, so nothing the match page draws with leaves BrawlTome

const step = z.number().int()

// a series a line from an older bh-native doesn't record comes out empty
function seriesOf<Value extends z.ZodType>(value: Value) {
  return z.array(z.tuple([step, value])).default([])
}

const stateSchema = z.object({
  facingRight: seriesOf(z.boolean()),
  status: seriesOf(z.string()),
  damage: seriesOf(z.number()),
  stocks: seriesOf(z.number().int()),
  weapon: seriesOf(z.string()),
  move: seriesOf(z.string()),
  hitstun: seriesOf(z.boolean()),
  dodging: seriesOf(z.boolean()),
  inAir: seriesOf(z.boolean()),
  airJumpsUsed: seriesOf(z.number().int()),
  invulnerable: seriesOf(z.boolean()),
  afterRespawn: seriesOf(z.boolean()),
  lastHit: seriesOf(step),
})

const knownEventTypes = new Set<string>(replayEventTypes)

// events of a type the schema doesn't know are left out, so a newer bh-native adding one changes nothing
const eventsSchema = z.preprocess(
  (events) => (Array.isArray(events) ? events.filter(isKnownEvent) : events),
  z.array(replayEventSchema),
)

function isKnownEvent(event: unknown): boolean {
  return typeof event === 'object' && event !== null && knownEventTypes.has(String((event as { type?: unknown }).type))
}

const trackSchema = z.object({ from: step, x: z.array(z.number()), y: z.array(z.number()) })

const timelineSchema = z.object({
  stepMs: z.number().int().positive(),
  startStep: step,
  endStep: step,
  events: eventsSchema,
  state: z.record(z.string(), stateSchema),
  positions: z.object({ every: z.number().int().positive() }).catchall(trackSchema),
})

type Timeline = z.infer<typeof timelineSchema>

/** The replay data of a stored line, as parsed JSON; throws for a line of a replay that didn't play. */
export function trimReplayData(raw: unknown, build: string): ReplayDataContract {
  const line = readReplayLine(raw)

  if (!line.played) throw new Error(`trim replay data: the replay didn't play (bh-native exit ${line.exit})`)

  const { timeline } = z.object({ timeline: timelineSchema.optional() }).parse(raw)

  return {
    version: REPLAY_DATA_VERSION,
    build,
    patch: line.patch,
    isReliable: line.reliability.isReliable,
    match: matchOf(line),
    stats: line.players.map(statsOf),
    timeline: timeline ? timelineOf(timeline) : null,
  }
}

function matchOf(line: PlayedLine): ReplayDataContract['match'] {
  const { match } = line

  const players = line.players.map((player) => ({
    slot: player.slot,
    team: player.team,
    brawlhallaId: player.brawlhallaId,
    name: player.name,
    legendId: player.legendId,
    legendName: player.legendName,
  }))

  return {
    mapId: match.mapId,
    mapName: match.mapName,
    modeName: match.modeName,
    queue: match.queue,
    isRanked: match.isRanked,
    isCustom: match.isCustom,
    hasTeams: match.hasTeams,
    stocks: match.stocks,
    durationMs: match.durationMs,
    players,
  }
}

function statsOf(player: PlayedLine['players'][number]): ReplayDataContract['stats'][number] {
  return {
    slot: player.slot,
    damageDealt: player.damageDealt,
    damageTaken: player.damageTaken,
    kos: player.kos,
    deaths: player.deaths,
    suicides: player.suicides,
    teamKos: player.teamKos,
    clashes: player.clashes,
    dodges: player.dodges,
    airDodges: player.airDodges,
    jumps: player.jumps,
    airJumps: player.airJumps,
    dashes: player.dashes,
    dashJumps: player.dashJumps,
    timeInAirMs: player.timeInAirMs,
    timeOnGroundMs: player.timeOnGroundMs,
    timeOnWallMs: player.timeOnWallMs,
    score: player.score,
    weapons: realWeaponsOf(player.weapons),
  }
}

// the player's dump holds a block per thing they held, weapon or not, and bh-native hands them all over. only the
// game's own weapons go out, so an item or a block a later build adds stays here
function realWeaponsOf(weapons: PlayedLine['players'][number]['weapons']): Record<string, Record<string, number>> {
  return Object.fromEntries(Object.entries(weapons).filter(([weapon]) => isRealWeapon(weapon)))
}

function timelineOf(timeline: Timeline): NonNullable<ReplayDataContract['timeline']> {
  const { every, ...tracks } = timeline.positions

  const slots = Object.entries(tracks)
    .filter(([key]) => isPlayerSlot(key))
    .map(([slot, track]) => ({ slot: Number(slot), ...track }))

  const state = Object.entries(timeline.state)
    .filter(([key]) => isPlayerSlot(key))
    .map(([slot, series]) => ({ slot: Number(slot), ...series }))

  return {
    stepMs: timeline.stepMs,
    startStep: timeline.startStep,
    endStep: timeline.endStep,
    events: timeline.events,
    positions: { every, slots },
    state,
  }
}

// the line keys state and positions by player slot; a key that is no slot names something else and is left out
function isPlayerSlot(key: string): boolean {
  const slot = Number(key)

  return Number.isInteger(slot) && slot >= 1
}

/**
 * A requested file's replay data, gzipped JSON, trimmed from its stored line on the first read and kept per build.
 * Null while the file has no stored line.
 */
export async function readReplayData(
  deps: Pick<ReplaysDeps, 'database' | 'objectStore'>,
  digest: string,
): Promise<Uint8Array | null> {
  const stored = await findStoredLine(deps.database.sql, digest)

  if (!stored) return null

  const key = replayDataKey(digest, stored.build, REPLAY_DATA_VERSION)
  const kept = await deps.objectStore.get(key)

  if (kept) return kept

  const line = await readStoredLine(deps.objectStore, stored.lineKey)
  const bytes = gzipJson(trimReplayData(line, stored.build))

  await deps.objectStore.put(key, bytes, 'application/gzip')

  return bytes
}
