import { replayArtStates } from './replay-art'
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
  team: z
    .number()
    .int()
    .describe("The game's team number: 1 or 2 in a team match, 0 for every player otherwise. Group by `side`"),
  side: z.number().int().describe('Group players by this: the team in a team match, the slot otherwise'),
  brawlhallaId: z.number().int(),
  name: z.string(),
  legendId: z.number().int(),
  legendName: z.string().describe("The game's own name, like `WU SHANG`"),
  legendDisplayName: z.string().describe('The name players know, like `Wu Shang`'),
})

export const replayEndings = ['stocks', 'time', 'cut-short'] as const

const replayResultSchema = z.object({
  winningSide: z.number().int().nullable().describe('The `side` that won. Null on a draw'),
  winningSlots: z.array(slot).describe('The players on the winning side. Empty on a draw'),
  endedBy: z
    .enum(replayEndings)
    .describe(
      '`stocks`: every side but one lost its last stock. `time`: a timed match, won on score. `cut-short`: a stock ' +
        'match that ended before that, because a player left or the time limit ran out. The winner of a cut-short ' +
        "match is the side that fell least, which can differ from the game's own result when a player left",
    ),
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
  result: replayResultSchema,
})

const replayWeaponStatsSchema = z.object({
  weapon: z.string().describe("The game's own name, like `Fists`, as in `weapons` and the events"),
  displayName: z.string().describe('The name players know, like `Gauntlets`'),
  timeHeldMs: z.number().int().describe('Time the player held it'),
  damageDealt: z.number().describe('Damage it dealt to opponents, not teammates'),
  damageTaken: z.number().describe('Damage the player took while holding it, from anyone, teammates included'),
  kos: z.number().int().describe("Opponents it KO'd"),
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
    .describe(
      "Per weapon by the game's own name, the game's own counters: `TimeHeld` (ms) and `DamageTaken` (damage taken " +
        'while holding it). Game weapons and `Unarmed`, no items. `weaponStats` has these with display names',
    ),
  weaponStats: z
    .array(replayWeaponStatsSchema)
    .describe(
      "Per weapon, from the game's own counters, most held first. Game weapons and `Unarmed`. Items like bombs " +
        'have no row, so what was done with them only counts in the totals above',
    ),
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
  teamDamage: z.boolean().describe('A hit on a teammate'),
})

export const koEventSchema = z.object({
  step,
  type: z.literal('ko'),
  player: slot,
  killer: slot.nullable().describe('Null when the player went out on their own'),
  damage: z.number().describe('Damage the player had taken this stock when they went out'),
  teamKo: z.boolean().describe("KO'd by a teammate"),
})

export const dodgeEventSchema = z.object({
  step,
  type: z.literal('dodge'),
  player: slot,
  kind: z.string().describe('Starts with `Fast` for the chase dodge after landing a hit'),
  direction: z.string().describe('Empty for a dodge on the spot'),
  air: z.boolean().describe('A dodge in the air'),
})

export const jumpEventSchema = z.object({
  step,
  type: z.literal('jump'),
  player: slot,
  air: z.boolean().describe('An air jump'),
})

export const plainEventSchema = z.object({
  step,
  type: z.enum(['dash', 'respawn']),
  player: slot,
})

export const weaponEventSchema = z.object({
  step,
  type: z.enum(['pickup', 'throw', 'drop']),
  player: slot,
  weapon: z.string().describe("The game's own name, like `Fists`"),
})

export const replayEventSchema = z.union([
  attackEventSchema,
  hitEventSchema,
  koEventSchema,
  dodgeEventSchema,
  jumpEventSchema,
  plainEventSchema,
  weaponEventSchema,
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
export type ReplayEnding = (typeof replayEndings)[number]

// patch-not-supported: bh-native doesn't play this patch yet. parse-failed: anything else went wrong
export const replayParseFailures = ['patch-not-supported', 'parse-failed'] as const

// where the art BrawlTome drew for a parse is served. a parse has art once its file is a BrawlTome match, which
// every ranked game is. its export starts when the parse is done
export const replayArtSchema = z
  .object({
    state: z
      .enum(replayArtStates)
      .describe(
        'Poll while this is `queued`: the art is being drawn, usually within two minutes. `ready`: it is drawn and ' +
          '`manifestUrl` points at it. `none`: this parse has no art, because its file is no BrawlTome match. ' +
          '`failed`: the last export failed. `none` and `failed` never turn into `ready` on their own, and ' +
          'sending the file again starts no new export; a `failed` match is drawn again the next time BrawlTome ' +
          'rebuilds its art',
      ),
    manifestUrl: z
      .string()
      .url()
      .nullable()
      .describe(
        'The manifest naming the art files of this match, as paths under `baseUrl`. Null until an export has ' +
          'finished once; a `queued` or `failed` export keeps the manifest it had. Always null when the state ' +
          'is `none`',
      ),
    baseUrl: z
      .string()
      .url()
      .nullable()
      .describe('Where the files the manifest names are served. Always null when the state is `none`'),
  })
  .meta({ id: 'ReplayArt' })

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
    art: replayArtSchema
      .nullable()
      .describe('Where the art of this match is served, as `GET /replay-api/parses/{id}/art` answers. Set when `done`'),
  })
  .meta({ id: 'ReplayParse' })

export const replayParseInputSchema = z.object({ file: z.file() })

export const replayParseIdSchema = z.object({ id: z.uuid() })

export type ReplayParseContract = z.infer<typeof replayParseSchema>
export type ReplayParseFailure = (typeof replayParseFailures)[number]

export type ReplayArtContract = z.infer<typeof replayArtSchema>
