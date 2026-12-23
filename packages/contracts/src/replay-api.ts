import { replayArtStates } from './replay-art'
import { z } from './zod'

// what the replay api sends a site for one parsed replay: the match, the game's own counters and the timeline,
// trimmed from bh-native's line. the line changes with bh-native's builds; this keeps its own version, and a field
// is only ever added, never removed or changed, so no schema here is strict

export const REPLAY_DATA_VERSION = 1

const step = z.number().int()
const slot = z.number().int().min(1)

// a value per step, recorded only when it changes: [step, value] pairs in step order
function seriesOf<Value extends z.ZodType>(value: Value) {
  return z.array(z.tuple([step, value]))
}

const replayPlayerSchema = z.object({
  slot,
  team: z.number().int().describe('1 or 2 in a team match, else 0'),
  side: z.number().int().describe('`team` in a team match, else `slot`. Group players by this'),
  brawlhallaId: z.number().int().describe('0 in a replay from before patch 10.09, which only names its players'),
  name: z.string(),
  legendId: z.number().int(),
  legendName: z.string().describe('Game name, like `WU SHANG`'),
  legendDisplayName: z.string().describe('Like `Wu Shang`'),
})

export const replayEndings = ['stocks', 'time', 'cut-short'] as const

const replayResultSchema = z.object({
  winningSide: z.number().int().nullable().describe('A `side`. Null on a draw'),
  winningSlots: z.array(slot).describe('Empty on a draw'),
  endedBy: z
    .enum(replayEndings)
    .describe(
      '`stocks`: only one side has stocks left. `time`: a timed match, won on score. `cut-short`: a stock match ended early (a player left or time ran ' +
        "out); the side that lost the fewest stocks wins, which can differ from the game's result when a player left",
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
  weapon: z.string().describe('Game name, like `Fists`'),
  displayName: z.string().describe('Like `Gauntlets`'),
  timeHeldMs: z.number().int(),
  damageDealt: z.number().describe('To opponents only'),
  damageTaken: z.number().describe('While holding it, teammates included'),
  kos: z.number().int().describe('Opponents only'),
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
    .describe('By weapon game name: `TimeHeld` (ms) and `DamageTaken`. `Unarmed` included, items not'),
  weaponStats: z
    .array(replayWeaponStatsSchema)
    .describe('Most held first. `Unarmed` has a row; items like bombs count only in the totals above'),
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
  teamDamage: z.boolean(),
})

export const koEventSchema = z.object({
  step,
  type: z.literal('ko'),
  player: slot,
  killer: slot.nullable().describe("Null when nobody KO'd them"),
  damage: z.number().describe('Taken this stock'),
  teamKo: z.boolean(),
})

export const dodgeEventSchema = z.object({
  step,
  type: z.literal('dodge'),
  player: slot,
  kind: z.string().describe('Starts with `Fast` for a chase dodge'),
  direction: z.string().describe('Empty for a spot dodge'),
  air: z.boolean(),
})

export const jumpEventSchema = z.object({
  step,
  type: z.literal('jump'),
  player: slot,
  air: z.boolean(),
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
  weapon: z.string().describe('Game name, like `Fists`'),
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
  x: z.array(z.number()),
  y: z.array(z.number()),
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
    lastHit: seriesOf(step).describe('Step of the last hit taken'),
  })
  .describe('`[step, value]` pairs, one per change. Empty when not recorded')

const replayTimelineSchema = z.object({
  stepMs: z.number().int().positive(),
  startStep: step,
  endStep: step,
  events: z.array(replayEventSchema),
  positions: z.object({
    every: z.number().int().positive().describe('Steps between samples'),
    slots: z.array(replayTrackSchema),
  }),
  state: z.array(replayStateSchema),
})

export const replayDataSchema = z
  .object({
    version: z.literal(REPLAY_DATA_VERSION),
    build: z.string().describe('Parser version'),
    patch: z.string().describe('Game patch'),
    isReliable: z.boolean().describe("False when the parse disagrees with the game's end-of-match counters"),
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
// every ranked game is. its export starts when somebody first asks for it
export const replayArtSchema = z
  .object({
    state: z
      .enum(replayArtStates)
      .describe('Poll while `queued`. `none`: the file is no BrawlTome match. Re-uploading never starts a new export'),
    manifestUrl: z
      .string()
      .url()
      .nullable()
      .describe(
        'Lists the art files as paths under `baseUrl`. Null until the first export finishes; a later `queued` ' +
          'or `failed` keeps it',
      ),
    baseUrl: z
      .string()
      .url()
      .nullable()
      .describe('Differs per match, and some files under it answer with a redirect. Null for `none`'),
  })
  .meta({ id: 'ReplayArt' })

// whether BrawlTome may show the match a site sent
export const replayVisibilities = ['public', 'private'] as const

const replayVisibilitySchema = z
  .enum(replayVisibilities)
  .describe('`private`: BrawlTome shows the match on none of its own pages. Your own calls answer the same')

// one file a site sent. patch, build and isReliable are set once it's done, failure once it failed. expired: its
// data was deleted because nobody read or sent it for a while; sending the file again parses it again
export const replayParseSchema = z
  .object({
    id: z.uuid(),
    status: z.enum(['queued', 'done', 'failed', 'expired']),
    visibility: replayVisibilitySchema,
    patch: z.string().nullable().describe('Game patch, set when `done`'),
    build: z.string().nullable().describe('Parser version, set when `done`'),
    isReliable: z
      .boolean()
      .nullable()
      .describe("Set when `done`. False when the parse disagrees with the game's end-of-match counters"),
    failure: z
      .enum(replayParseFailures)
      .nullable()
      .describe(
        'Set when `failed`. `patch-not-supported`: from before patch 8.03, or too new; retry a new one after a parser update',
      ),
    art: replayArtSchema.nullable().describe('Set when `done`, once `/art` was called for this match'),
  })
  .meta({ id: 'ReplayParse' })

export const replayParseInputSchema = z.object({ file: z.file(), visibility: replayVisibilitySchema.optional() })

export const replayParseIdSchema = z.object({ id: z.uuid() })

export const replayVisibilityInputSchema = replayParseIdSchema.extend({ visibility: replayVisibilitySchema })

export const replayVisibilityAnswerSchema = z
  .object({ id: z.uuid(), visibility: replayVisibilitySchema })
  .meta({ id: 'ReplayVisibility' })

export type ReplayParseContract = z.infer<typeof replayParseSchema>
export type ReplayVisibility = (typeof replayVisibilities)[number]
export type ReplayParseFailure = (typeof replayParseFailures)[number]

export type ReplayArtContract = z.infer<typeof replayArtSchema>
