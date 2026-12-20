import type { ReplayDataContract } from '@brawltome/contracts'
import { REPLAY_DATA_VERSION, replayDataSchema } from '@brawltome/contracts'
import { isRealWeapon, legendNamesOf } from '@brawltome/match-insights'
import { z } from 'zod'
import { findStoredLine } from './extracts'
import { REPLAY_DATA_TRIM, replayDataKey } from './keys'
import type { PlayedLine } from './line'
import { readReplayLine } from './line'
import { resultOf, sideOf } from './match-result'
import type { ReplaysDeps } from './model'
import { readEvents } from './replay-events'
import { gzipJson, readStoredLine } from './stored-json'
import { weaponStatsOf } from './weapon-stats'

// the replay api's data for one replay, trimmed from its line. only what the schemas below name is kept: no looks,
// animations, game objects or inputs, which the full timeline (replay-timeline.ts) carries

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

const trackSchema = z.object({ from: step, x: z.array(z.number()), y: z.array(z.number()) })

const timelineSchema = z.object({
  stepMs: z.number().int().positive(),
  startStep: step,
  endStep: step,
  events: z.array(z.unknown()),
  state: z.record(z.string(), stateSchema),
  positions: z.object({ every: z.number().int().positive() }).catchall(trackSchema),
})

type Timeline = z.infer<typeof timelineSchema>

// throws for a line of a replay that didn't play
export function trimReplayData(raw: unknown, build: string): ReplayDataContract {
  const line = readReplayLine(raw)

  if (!line.played) {
    throw new Error(`trim replay data: the replay didn't play (bh-native exit ${line.exit})`)
  }

  const { timeline, stats } = z
    .object({ timeline: timelineSchema.optional(), stats: z.record(z.string(), z.unknown()) })
    .parse(raw)

  const data = {
    version: REPLAY_DATA_VERSION,
    build,
    patch: line.patch,
    isReliable: line.reliability.isReliable,
    match: matchOf(line),
    stats: line.players.map((player) => statsOf(player, stats[`Player${player.slot}`])),
    timeline: timeline ? timelineOf(timeline, line) : null,
  }

  // the contract is what leaves BrawlTome, so it says what the data is, not the shapes above
  return replayDataSchema.parse(data)
}

function matchOf(line: PlayedLine): ReplayDataContract['match'] {
  const { match } = line

  const players = line.players.map((player) => ({
    slot: player.slot,
    team: player.team,
    side: sideOf(player, match.hasTeams),
    brawlhallaId: player.brawlhallaId,
    name: player.name,
    legendId: player.legendId,
    legendName: player.legendName,
    legendDisplayName: legendNamesOf({ id: player.legendId, name: player.legendName }).legendName,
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
    result: resultOf(line.players, match.hasTeams, match.stocks),
  }
}

// dump: the player's block of the line's stats, which has the counters per move that the line player leaves out
function statsOf(player: PlayedLine['players'][number], dump: unknown): ReplayDataContract['stats'][number] {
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
    weaponStats: weaponStatsOf(dump),
  }
}

// the player's dump holds a block per thing they held, weapon or not, and bh-native hands them all over. only the
// game's own weapons go out, so an item or a block a later build adds stays here
function realWeaponsOf(weapons: PlayedLine['players'][number]['weapons']): Record<string, Record<string, number>> {
  return Object.fromEntries(Object.entries(weapons).filter(([weapon]) => isRealWeapon(weapon)))
}

function timelineOf(timeline: Timeline, line: PlayedLine): NonNullable<ReplayDataContract['timeline']> {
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
    events: readEvents(timeline.events, line),
    positions: { every, slots },
    state,
  }
}

// the line keys state and positions by player slot; a key that is no slot names something else and is left out
function isPlayerSlot(key: string): boolean {
  const slot = Number(key)

  return Number.isInteger(slot) && slot >= 1
}

// gzipped JSON, trimmed from the stored line on the first read and kept per build; null while there is no line
export async function readReplayData(
  deps: Pick<ReplaysDeps, 'database' | 'objectStore'>,
  digest: string,
): Promise<Uint8Array | null> {
  const stored = await findStoredLine(deps.database.sql, digest)

  if (!stored) {
    return null
  }

  const key = replayDataKey(digest, stored.build, REPLAY_DATA_TRIM)
  const kept = await deps.objectStore.get(key)

  if (kept) {
    return kept
  }

  const line = await readStoredLine(deps.objectStore, stored.lineKey)
  const bytes = gzipJson(trimReplayData(line, stored.build))

  await deps.objectStore.put(key, bytes, 'application/gzip')

  return bytes
}
