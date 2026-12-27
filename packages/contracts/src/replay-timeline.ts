import { replayEventSchema } from './replay-parses'
import { z } from './zod'

// everything in bh-native's timeline that describes a match: each step of every player and game object, the
// animations and looks they are drawn with, and the events. enough to play a match back and transcribe it without a
// parser. it keeps its own version like ReplayData, and a field is only ever added, so no schema here is strict

export const REPLAY_TIMELINE_VERSION = 1

const step = z.number().int()
const slot = z.number().int().min(1)
const animationIndex = z.number().int().nonnegative()

// a value per step, recorded only when it changes: [step, value] pairs in step order
function seriesOf<Value extends z.ZodType>(value: Value) {
  return z.array(z.tuple([step, value]))
}

// what is shown from a step on: the animation by index (null for none), the 0-based frame at that step, and how many
// frames it moves on per step
const animationRunSchema = z.tuple([step, animationIndex.nullable(), z.number(), z.number()])

function animationRunsOf(indexInto: string) {
  return z
    .array(animationRunSchema)
    .describe(
      `\`[step, animation, firstFrame, framesPerStep]\`. \`animation\` indexes \`${indexInto}\`, null while nothing ` +
        'is shown. Frame at step s: `floor(firstFrame + framesPerStep * (s - step))`, held on the last frame',
    )
}

const animationNameSchema = z.object({
  class: z.string().describe('Class in the game files'),
  name: z.string().describe('Animation in that class'),
})

const artType = z.number().int().describe('0 any, 1 weapon, 2 costume, others as the game has them')

const customArtSchema = z.object({
  file: z.string().describe('SWF file'),
  name: z.string().describe('A bone draws the symbol `<bone>_<name>` from `file` when there is one'),
  artType,
  right: z.boolean().describe('For right-side bones, on a skin with separate left and right art'),
})

const colorSwapSchema = z.object({
  from: z.number().int().describe('0xRRGGBB in the art'),
  to: z.number().int().describe('0xRRGGBB drawn instead. 0 swaps nothing'),
  artType,
})

const lookSchema = z.object({
  customArt: z.array(customArtSchema),
  colorSwaps: z
    .array(colorSwapSchema)
    .describe("A colour takes its first swap of the piece's art type, else its first of type 0"),
})

const drawOrderSchema = seriesOf(z.number().int().nonnegative()).describe(
  'Where it is drawn among the players and the objects, in one set of numbers for all of them. Of two at a step, the ' +
    'higher is drawn over the lower. Empty when not recorded',
)

const buttonsSchema = z
  .array(z.string())
  .describe(
    'Buttons held: `up`, `down`, `left`, `right`, `jump`, `lightAttack`, `heavyAttack`, `dodge`, `throw`, ' +
      '`taunt1` and so on. An unnamed bit is `bit<value>`',
  )

const timelineStateSchema = z
  .object({
    slot,
    status: seriesOf(z.string()).describe('`spawning`, `live`, `ko`, `respawning` or `eliminated`'),
    damage: seriesOf(z.number()).describe('Taken this stock'),
    stocks: seriesOf(z.number().int()).describe('Stocks left'),
    weapon: seriesOf(z.string()).describe('Weapon or item held, `Unarmed` for none'),
    move: seriesOf(z.string()).describe('Game name, empty for none'),
    facingRight: seriesOf(z.boolean()),
    inAir: seriesOf(z.boolean()),
    onWall: seriesOf(z.boolean()),
    hitstun: seriesOf(z.boolean()),
    dodging: seriesOf(z.boolean()),
    gravityCancel: seriesOf(z.boolean()),
    airJumpsUsed: seriesOf(z.number().int()),
    invulnerable: seriesOf(z.boolean()),
    afterRespawn: seriesOf(z.boolean()).describe('Until a move or 2.5 s'),
    lastHit: seriesOf(step).describe('Step of the last hit taken'),
    input: seriesOf(buttonsSchema),
    animation: animationRunsOf('animations'),
    look: seriesOf(z.number().int().nonnegative()).describe('Index into `playerLooks`'),
    order: drawOrderSchema,
  })
  .describe('`[step, value]` pairs, one per change. Empty when not recorded')

const transformSchema = z
  .array(z.tuple([step, z.number(), z.number(), z.number(), z.number(), z.number(), z.number()]))
  .describe(
    "`[step, a, b, c, d, tx, ty]` keys, to level units: `x' = a*x + c*y + tx`, `y' = b*x + d*y + ty`. Linear " +
      'between keys',
  )

const levelTintSchema = z
  .tuple([z.number().int(), z.number().int(), z.number()])
  .describe(
    "`[multiplier, offset, fraction]`: the level's two colours, 0xRRGGBB, and how much of them the art takes on. Each " +
      'channel is `in * (1 + (multiplier / 255 - 1) * fraction) + floor(offset * fraction)`',
  )

const objectSchema = z.object({
  from: step.describe('First step drawn'),
  to: step.describe('First step no longer drawn'),
  owner: slot.nullable().describe('Slot it belongs to'),
  follows: slot.nullable().describe('Slot it is attached to. `transform` already moves with them'),
  file: z.string().describe('SWF file'),
  class: z.string().describe('Animation class'),
  look: z.number().int().nonnegative().nullable().describe('Index into `objectLooks`'),
  behind: z.boolean().describe('Drawn under every player. In a replay without `order`, under the first one'),
  order: drawOrderSchema,
  animation: animationRunsOf('objectAnimations'),
  transform: transformSchema,
  alpha: seriesOf(z.number()).describe('0 to 1. 1 when empty'),
  tint: levelTintSchema.nullable().describe("The level's colour on a companion, null for any other object"),
})

const sidekickStateSchema = z.enum(['waiting', 'coming', 'carrying', 'dropping', 'passing', 'hidden', 'gone'])

const sidekickSchema = z.object({
  slot,
  file: z.string().describe('SWF file'),
  class: z.string().describe('Animation class'),
  look: z.number().int().nonnegative().nullable().describe('Index into `objectLooks`'),
  tint: levelTintSchema
    .nullable()
    .describe("The level's colour on it while it waits and comes, 0.01 more of it each step after it lets go"),
  area: z
    .tuple([z.number(), z.number(), z.number(), z.number()])
    .describe('`[x, y, width, height]` it flies about in while it waits'),
  states: seriesOf(sidekickStateSchema).describe(
    '`waiting`, `coming` for its player after a KO, `carrying` them in, `dropping` them, `passing` over for the ' +
      'Sidekick Summoner, `hidden` in a taunt, or `gone` with a player who is out',
  ),
  animation: animationRunsOf('objectAnimations'),
  transform: transformSchema.describe(
    'As on `objects`, while it carries, drops or passes. The game picks where it waits at random and draws it by the ' +
      "camera, so a replay doesn't have that",
  ),
})

// the level as bh-native reads it from the game, passed on as it comes. everything is in level units, y down
const collisionSchema = z.object({
  type: z.number().int().describe('Named in `stage.collisionTypes`'),
  line: z.tuple([z.number(), z.number(), z.number(), z.number()]).describe('`[x1, y1, x2, y2]` when it appeared'),
  from: step.optional().describe('Absent when it was there from `stage.step`'),
  to: step.optional().describe('Step it went. Absent when it stayed to the end'),
  moves: z
    .array(z.tuple([step, z.number(), z.number(), z.number(), z.number()]))
    .optional()
    .describe('`[step, x1, y1, x2, y2]` keys. Linear between keys, held at the last'),
})

const blastZonesSchema = z
  .object({
    left: z.number(),
    top: z.number(),
    right: z.number(),
    bottom: z.number(),
    extra: z.number(),
    hardLeft: z.boolean(),
    hardRight: z.boolean(),
    softTop: z.boolean(),
  })
  .describe(
    'KO lines for a player in hitstun. Out of hitstun each line is `extra` further out, except a hard side, and ' +
      "the top only with `softTop`; without it the top's rule isn't in the timeline. Absent when the parser " +
      'could not read them',
  )

const stageSchema = z.object({
  step: step.describe('Step the stage was read'),
  collisionTypes: z
    .array(z.tuple([z.number().int(), z.string()]))
    .describe('`[type, name]`, such as `[1, "HardCollision"]` and `[2, "SoftCollision"]`'),
  collisions: z.array(collisionSchema),
  respawns: z
    .array(z.tuple([z.number(), z.number(), z.boolean()]))
    .describe('`[x, y, initial]`. `initial`: where the match starts'),
  cameraBounds: z.tuple([z.number(), z.number(), z.number(), z.number()]).describe('`[x, y, width, height]`'),
  blastZones: blastZonesSchema.optional(),
})

// a value at every step as bh-native writes it: whole numbers, each the change from the last number, the first from 0.
// the list that holds them says how to add them up and what null stands for
const deltas = z.array(z.number().int().nullable())

const motionSchema = z.object({
  slot,
  from: step.describe('Step of the first value'),
  x: deltas.describe('Changes to feet x; the running sum is in tenths of a level unit'),
  y: deltas.describe('Changes to feet y, down; the running sum is in tenths of a level unit'),
  vx: deltas.describe('Changes to velocity x; the running sum is in hundredths of a level unit per 1/24 s'),
  vy: deltas.describe('Changes to velocity y, down; the running sum is in hundredths of a level unit per 1/24 s'),
  fastFall: seriesOf(z.boolean()).describe(
    'The game asks for the fast fall animation (down held in the air). Another animation can take over',
  ),
})

const hitboxPartSchema = z
  .tuple([z.number().int().nonnegative(), z.number(), z.number(), z.number(), z.number()])
  .describe(
    "`[part, x, y, radiusX, radiusY]`: `part` indexes the move's per-part lists in the game's power data. Centre " +
      'and half sizes in level units, y down, to a tenth. The game tests the capsule that fits this box, its radius the ' +
      'smaller half size',
  )

const hurtboxSchema = z.object({
  slot,
  from: step.describe('Step of the first value'),
  x: deltas,
  y: deltas,
  lineX: deltas,
  lineY: deltas,
  radius: deltas,
})

const launchSchema = z.object({
  step: step.describe('Step of the hit'),
  attacker: z.number().int().nonnegative().describe('Slot, 0 when no player hit'),
  victim: slot,
  move: z.string().describe('Power in the game data, such as `AxeAir`'),
  strength: z.number().describe('Length of the impulse, to a tenth'),
  angle: z
    .number()
    .describe("Degrees, to a tenth: 0 right, 90 up, 180 left, negative down. Up is against the level's y"),
  stunMs: z.number().describe('16 a step. A few moves take 5 ms off, so not always whole steps'),
  di: z
    .string()
    .describe(
      'Directions held that turned the impulse, such as `up` or `down-left`. Empty without DI, which is most hits',
    ),
  angleBeforeDi: z
    .number()
    .nullable()
    .describe(
      'Null without DI. The game may still change the impulse after DI, so the difference to `angle` is not ' +
        'always the DI alone',
    ),
})

const castSchema = z.object({
  step: step.describe('Step the move started'),
  player: slot,
  move: z.string().describe('Power in the game data, such as `LanceNeutral`'),
  powerId: z.number().int().nonnegative(),
  flags: z
    .number()
    .int()
    .min(0)
    .max(2 ** 32 - 1)
    .describe('32 unsigned bits as the move started. Not named yet'),
  exhausted: z.boolean().describe('The spent version, such as a recovery used again before landing'),
  parent: z
    .number()
    .int()
    .nonnegative()
    .nullable()
    .describe(
      'Index in `casts` of the earlier part of the same attack, such as `SpearNeutral` before ' +
        '`SpearNeutralCombo`. Null for the first part, or when that part was left out. Not the previous attack ' +
        'pressed',
    ),
})

const hitboxRunSchema = z.object({
  player: slot,
  move: z.string().describe('Power in the game data, such as `BaseNeutralCombo`'),
  from: step.describe('Step of the first entry in `steps`'),
  steps: z
    .array(z.array(hitboxPartSchema))
    .describe(
      'One entry per step from `from`: the parts the game tested. A part the parser could not read is left ' +
        'out, which can leave a step empty',
    ),
})

const trackSchema = z.object({
  slot,
  from: step.describe('Step of the first sample'),
  x: z.array(z.number()),
  y: z.array(z.number()),
})

const playedSoundSchema = z.tuple([
  step,
  z.number().int().nonnegative(),
  z.number().nonnegative().nullable(),
  step.nullable(),
])

const soundsSchema = z.object({
  names: z.array(z.string()).describe("The sounds' names in the game's sound banks, each once"),
  played: z
    .array(playedSoundSchema)
    .describe(
      '`[step, name, strength, stopStep]`, in step order. `name` indexes `names`. `strength` is how hard the hit is ' +
        'that it is the sound of, `stopStep` where the game ends it; null for a sound without them',
    ),
})

export const replayTimelineSchema = z
  .object({
    version: z.literal(REPLAY_TIMELINE_VERSION),
    build: z.string().describe('Parser version'),
    patch: z.string().describe('Game patch'),
    stepMs: z.number().int().positive(),
    startStep: step,
    endStep: step,
    stepZeroTime: z.number().nullable().describe('Game clock at step 0, in ms. Times the respawn blink'),
    events: z.array(replayEventSchema),
    positions: z
      .object({
        every: z.number().int().positive().describe('Steps between samples'),
        slots: z.array(trackSchema),
      })
      .describe('Feet, in level units, y down'),
    state: z.array(timelineStateSchema),
    animations: z.array(animationNameSchema).describe('Indexed by `state.animation`'),
    playerLooks: z.array(lookSchema).describe('Skins, colours and weapon skins, indexed by `state.look`'),
    objects: z
      .array(objectSchema)
      .describe('Projectiles, thrown weapons, items, pets and effects, in order of appearance'),
    objectAnimations: z.array(animationNameSchema).describe('Indexed by `objects.animation`'),
    objectLooks: z.array(lookSchema).describe('Indexed by `objects.look`'),
    stage: stageSchema.nullable().describe('In level units, y down'),
    motion: z
      .array(motionSchema)
      .nullable()
      .describe(
        'Per player. `x`, `y`, `vx` and `vy` hold one change per step from `from`; the running sum is the value, ' +
          'null where the game held no number. A free player with velocity `v` moves `v × stepMs × 24 / 1000` ' +
          'level units a step, 0.384 v at 16 ms; walls and grabs move them otherwise. The lists can end before the ' +
          'match does',
      ),
    hitboxes: z
      .array(hitboxRunSchema)
      .nullable()
      .describe(
        'One entry per use of a move, in the order they started, over the steps in a row the game tested it. ' +
          "Players' own moves only, not companions'. Part kinds the game never tests are left out",
      ),
    hurtboxes: z
      .array(hurtboxSchema)
      .nullable()
      .describe(
        'Per player, a capsule: every point within `radius` of the line from `x, y` to `x + lineX, y + lineY`. ' +
          'Each list holds one change per step from `from`; the running sum is in tenths of a level unit, y ' +
          'down. Null where the game did not test the player, which is most steps: it tests only when something ' +
          'comes near, mostly a move. The first test at a step counts. The lists can end before the match does',
      ),
    launches: z
      .array(launchSchema)
      .nullable()
      .describe(
        'Hits that knocked a player back, in step order, with the no-damage hits `events` leaves out. Drift in ' +
          'hitstun is in `motion`',
      ),
    casts: z
      .array(castSchema)
      .nullable()
      .describe(
        'Each move a player started, in step order: attacks, and the jumps, dashes and landings the game also runs ' +
          'as moves',
      ),
    shakes: seriesOf(z.number().nonnegative())
      .nullable()
      .describe(
        '`[step, strength]` pairs, in step order: the game shakes the screen from `step` for `strength` steps, not ' +
          'always a whole number. At step `s` the level moves `step + strength - s + 1` 1920ths of the screen width ' +
          'in a random direction. One that would end no later than the shake still going is left out',
      ),
    sidekicks: z
      .array(sidekickSchema)
      .nullable()
      .describe('Per player, the sidekick that carries them back in after a KO'),
    sounds: soundsSchema
      .nullable()
      .describe('Each sound the game played, music and announcer included. Some come after `endStep`'),
  })
  .meta({ id: 'ReplayTimeline' })

export type ReplayTimelineContract = z.infer<typeof replayTimelineSchema>
