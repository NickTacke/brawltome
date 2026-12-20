import { z } from './zod'

// what the replay api sends a site for one parsed replay: the match, the game's own counters and the timeline,
// trimmed from bh-native's line. the line changes with bh-native's builds; this keeps its own version, and a field
// is only ever added, never removed or changed, so no schema here is strict

export const REPLAY_DATA_VERSION = 1

const step = z.number().int().describe('Step of the match; a step lasts `timeline.stepMs` ms')
const slot = z.number().int().min(1)

// a value per step, recorded only when it changes: [step, value] pairs in step order
function seriesOf<Value extends z.ZodType>(value: Value) {
  return z.array(z.tuple([step, value]))
}

const replayPlayerSchema = z.object({
  slot,
  team: z.number().int(),
  brawlhallaId: z.number().int(),
  name: z.string(),
  legendId: z.number().int(),
  legendName: z.string(),
})

const replayMatchSchema = z.object({
  mapId: z.number().int(),
  mapName: z.string(),
  modeName: z.string(),
  queue: z.string().nullable(),
  isRanked: z.boolean(),
  isCustom: z.boolean(),
  hasTeams: z.boolean(),
  stocks: z.number().int().nullable().describe('Null for a timed match'),
  durationMs: z.number().int().nonnegative(),
  players: z.array(replayPlayerSchema),
})

// the game's own end-of-match counters for one player
const replayStatsSchema = z.object({
  slot,
  damageDealt: z.number(),
  damageTaken: z.number(),
  kos: z.number().int(),
  deaths: z.number().int(),
  suicides: z.number().int(),
  teamKos: z.number().int(),
  clashes: z.number().int(),
  dodges: z.number().int(),
  airDodges: z.number().int(),
  jumps: z.number().int(),
  airJumps: z.number().int(),
  dashes: z.number().int(),
  dashJumps: z.number().int(),
  timeInAirMs: z.number().int(),
  timeOnGroundMs: z.number().int(),
  timeOnWallMs: z.number().int(),
  score: z.number().int().nullable().describe('Null for a stock match'),
  weapons: z
    .record(z.string(), z.record(z.string(), z.number()))
    .describe("Per weapon, the game's own counters under its own names. Game weapons only, no items"),
})

export const attackEventSchema = z.object({
  step,
  type: z.literal('attack'),
  player: slot,
  move: z.string(),
  weapon: z.string(),
  signature: z.boolean(),
  air: z.boolean(),
})

export const hitEventSchema = z.object({
  step,
  type: z.literal('hit'),
  attacker: slot,
  target: slot,
  move: z.string(),
  weapon: z.string(),
  damage: z.number(),
  x: z.number().describe('Where the hit landed'),
  y: z.number().describe('Where the hit landed'),
})

export const koEventSchema = z.object({
  step,
  type: z.literal('ko'),
  player: slot,
  killer: slot.nullable().describe('Null when the player went out on their own'),
  damage: z.number(),
})

export const dodgeEventSchema = z.object({
  step,
  type: z.literal('dodge'),
  player: slot,
  kind: z.string().describe('Starts with `Fast` for the chase dodge after landing a hit'),
  direction: z.string().describe('Empty for a dodge on the spot'),
})

const movementEventSchema = z.object({
  step,
  type: z.enum(['jump', 'dash', 'pickup', 'throw', 'drop', 'respawn']),
  player: slot,
})

export const replayEventSchema = z.union([
  attackEventSchema,
  hitEventSchema,
  koEventSchema,
  dodgeEventSchema,
  movementEventSchema,
])

const replayTrackSchema = z.object({
  slot,
  from: step.describe('Step of the first sample'),
  x: z.array(z.number()).describe('One sample every `positions.every` steps'),
  y: z.array(z.number()).describe('One sample every `positions.every` steps'),
})

const replayStateSchema = z
  .object({
    slot,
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
    lastHit: seriesOf(step).describe('Step of the last hit the player took'),
  })
  .describe('Per player, `[step, value]` pairs recorded when the value changes. Empty when not recorded')

const replayTimelineSchema = z.object({
  stepMs: z.number().int().positive().describe('Length of a step in ms. Times in the timeline are in steps'),
  startStep: step,
  endStep: step,
  events: z.array(replayEventSchema),
  positions: z.object({
    every: z.number().int().positive().describe('Steps between two samples'),
    slots: z.array(replayTrackSchema),
  }),
  state: z.array(replayStateSchema),
})

export const replayDataSchema = z
  .object({
    version: z.literal(REPLAY_DATA_VERSION),
    build: z.string().describe('Parser version'),
    patch: z.string().describe('Game patch'),
    isReliable: z.boolean().describe("False when the parse doesn't match the game's own end-of-match counters"),
    match: replayMatchSchema,
    stats: z.array(replayStatsSchema),
    timeline: replayTimelineSchema.nullable().describe('Null for a custom room'),
  })
  .meta({ id: 'ReplayData' })

export type ReplayDataContract = z.infer<typeof replayDataSchema>
export type ReplayEventContract = z.infer<typeof replayEventSchema>
export type ReplayStateContract = z.infer<typeof replayStateSchema>

// patch-not-supported: bh-native doesn't play this patch yet. parse-failed: anything else went wrong
export const replayParseFailures = ['patch-not-supported', 'parse-failed'] as const

// one file a site sent. patch, build and isReliable are set once it's done, failure once it failed. expired: its
// data is kept for 7 days after the file was last sent; sending the file again parses it again
export const replayParseSchema = z
  .object({
    id: z.uuid(),
    status: z.enum(['queued', 'done', 'failed', 'expired']),
    patch: z.string().nullable().describe('Game patch, set when `done`'),
    build: z.string().nullable().describe('Parser version, set when `done`'),
    isReliable: z
      .boolean()
      .nullable()
      .describe("Set when `done`. False when the parse doesn't match the game's own end-of-match counters"),
    failure: z
      .enum(replayParseFailures)
      .nullable()
      .describe('Set when `failed`. Retry `patch-not-supported` after a parser update'),
  })
  .meta({ id: 'ReplayParse' })

export const replayParseInputSchema = z.object({ file: z.file() })

export const replayParseIdSchema = z.object({ id: z.uuid() })

export type ReplayParseContract = z.infer<typeof replayParseSchema>
export type ReplayParseFailure = (typeof replayParseFailures)[number]
