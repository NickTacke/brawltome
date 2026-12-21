import { replayEventSchema } from './replay-api'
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
      `\`[step, animation, firstFrame, framesPerStep]\` from \`step\` on, \`animation\` an index into \`${indexInto}\` ` +
        'or null while nothing is shown. At step s the frame is `floor(firstFrame + framesPerStep * (s - step))`, ' +
        "held on the animation's last frame",
    )
}

const animationNameSchema = z.object({
  class: z.string().describe('Animation class in the game files'),
  name: z.string().describe('Animation in that class'),
})

const artType = z
  .number()
  .int()
  .describe('Art the entry applies to: 0 any, 1 weapon, 2 costume, others as the game has them')

const customArtSchema = z.object({
  file: z.string().describe('SWF file the art is in'),
  name: z
    .string()
    .describe('A bone takes the symbol `<bone>_<name>` from `file` in place of its own art, when there is one'),
  artType,
  right: z.boolean().describe('Art for the right-side bones of a skin with different left and right art'),
})

const colorSwapSchema = z.object({
  from: z.number().int().describe('Colour in the art, as 0xRRGGBB'),
  to: z.number().int().describe('Colour drawn instead, as 0xRRGGBB. 0 swaps nothing'),
  artType,
})

const lookSchema = z.object({
  customArt: z.array(customArtSchema),
  colorSwaps: z
    .array(colorSwapSchema)
    .describe("In the game's order: a colour takes its first swap of the piece's art type, else its first of type 0"),
})

const buttonsSchema = z
  .array(z.string())
  .describe(
    'Buttons held: up, down, left, right, jump, lightAttack, heavyAttack, dodge, throw, taunt1 and so on. ' +
      'A bit the parser has no name for is named `bit<value>`',
  )

const timelineStateSchema = z
  .object({
    slot,
    status: seriesOf(z.string()).describe('`spawning`, `live`, `ko`, `respawning` or `eliminated`'),
    damage: seriesOf(z.number()).describe('Damage taken this stock'),
    stocks: seriesOf(z.number().int()).describe('Stocks left'),
    weapon: seriesOf(z.string()).describe('Held weapon or item, `Unarmed` for none'),
    move: seriesOf(z.string()).describe('Move in progress by its game name, empty for none'),
    facingRight: seriesOf(z.boolean()),
    inAir: seriesOf(z.boolean()),
    onWall: seriesOf(z.boolean()),
    hitstun: seriesOf(z.boolean()),
    dodging: seriesOf(z.boolean()),
    gravityCancel: seriesOf(z.boolean()).describe('In a gravity cancel'),
    airJumpsUsed: seriesOf(z.number().int()),
    invulnerable: seriesOf(z.boolean()).describe("Can't be hit, as in a dodge"),
    afterRespawn: seriesOf(z.boolean()).describe('Blinking after a respawn, until a move or 2.5 s'),
    lastHit: seriesOf(step).describe('Step of the last hit the player took'),
    input: seriesOf(buttonsSchema),
    animation: animationRunsOf('animations'),
    look: seriesOf(z.number().int().nonnegative()).describe('Index into `playerLooks` the player is drawn in'),
  })
  .describe('Per player, `[step, value]` pairs recorded when the value changes. Empty when not recorded')

const objectSchema = z.object({
  from: step.describe('First step it is drawn'),
  to: step.describe('First step it is no longer drawn'),
  owner: slot.nullable().describe('Player it belongs to'),
  follows: slot.nullable().describe('Player it is attached to; `transform` already moves with them'),
  file: z.string().describe('SWF file its animation is in'),
  class: z.string().describe('Its animation class'),
  look: z.number().int().nonnegative().nullable().describe('Index into `objectLooks`, null for none'),
  behind: z.boolean().describe('Drawn under the players'),
  animation: animationRunsOf('objectAnimations'),
  transform: z
    .array(z.tuple([step, z.number(), z.number(), z.number(), z.number(), z.number(), z.number()]))
    .describe(
      "`[step, a, b, c, d, tx, ty]` keys from its own units to level units: `x' = a*x + c*y + tx`, " +
        "`y' = b*x + d*y + ty`. Linear between keys",
    ),
  alpha: seriesOf(z.number()).describe('Opacity from 0 to 1, 1 when empty'),
})

// the same events as ReplayData's
export const replayTimelineEventSchema = replayEventSchema

// the level as bh-native reads it from the game, passed on as it comes. everything is in level units, y down
const collisionSchema = z.object({
  type: z.number().int().describe('Kind of line, named in `stage.collisionTypes`'),
  line: z
    .tuple([z.number(), z.number(), z.number(), z.number()])
    .describe('`[x1, y1, x2, y2]`, its ends when it appeared'),
  from: step.optional().describe('Step it appeared. Left out when it was there from `stage.step`'),
  to: step.optional().describe('Step it went. Left out when it stayed to the end'),
  moves: z
    .array(z.tuple([step, z.number(), z.number(), z.number(), z.number()]))
    .optional()
    .describe('`[step, x1, y1, x2, y2]` keys of a moving line, straight between them, held at the last'),
})

const blastZonesSchema = z
  .object({
    left: z.number(),
    top: z.number(),
    right: z.number(),
    bottom: z.number(),
    extra: z.number().describe('How much further out a line is for a player not in hitstun'),
    hardLeft: z.boolean().describe('The left line has no `extra`'),
    hardRight: z.boolean().describe('The right line has no `extra`'),
    softTop: z.boolean().describe('The top line has `extra` for a player not in hitstun'),
  })
  .describe(
    'Where a player in hitstun is knocked out. For a player not in hitstun, add `extra` past each side that is ' +
      'not hard, and past the top only when `softTop`. Without `softTop`, when the top counts for such a player ' +
      'depends on a state the timeline does not record. Left out when the parser could not read them',
  )

const stageSchema = z.object({
  step: step.describe('Step the stage was read'),
  collisionTypes: z
    .array(z.tuple([z.number().int(), z.string()]))
    .describe('`[type, name]` from the game, such as `[1, "HardCollision"]` and `[2, "SoftCollision"]`'),
  collisions: z.array(collisionSchema).describe('Every collision line of the level'),
  respawns: z
    .array(z.tuple([z.number(), z.number(), z.boolean()]))
    .describe('`[x, y, initial]`, `initial` for where the match starts'),
  cameraBounds: z
    .tuple([z.number(), z.number(), z.number(), z.number()])
    .describe('`[x, y, width, height]` the camera stays inside'),
  blastZones: blastZonesSchema.optional(),
})

// a value at every step as bh-native writes it: whole numbers of 1/perUnit, each the change from the last number
function deltasOf(what: string, perUnit: number, unit: string, nullFor = 'a step the game held no number for') {
  return z
    .array(z.number().int().nullable())
    .describe(
      `${what}, one per step from \`from\`. Each is the change from the last value, the first from 0; the ` +
        `running sum divided by ${perUnit} is in ${unit}. Null for ${nullFor}`,
    )
}

const motionSchema = z.object({
  slot,
  from: step.describe('Step of the first value'),
  x: deltasOf("The feet's x, the point `positions` has", 10, 'level units'),
  y: deltasOf("The feet's y, down", 10, 'level units'),
  vx: deltasOf('Velocity along x', 100, 'level units per 1/24 s'),
  vy: deltasOf('Velocity along y, down', 100, 'level units per 1/24 s'),
  fastFall: seriesOf(z.boolean()).describe(
    'True while the game asks for the fast fall animation (down held in the air). It plays only when no other ' +
      'animation takes over',
  ),
})

const hitboxPartSchema = z
  .tuple([z.number().int().nonnegative(), z.number(), z.number(), z.number(), z.number()])
  .describe(
    "`[part, x, y, radiusX, radiusY]`: `part` the index of the part in the move's per-part lists in the game's " +
      'power data, the centre `x`, `y` in level units (y down), and half the width and half the height, to a ' +
      'tenth. The game tests the capsule that fits this box, its radius the smaller of the two',
  )

const untested = 'a step the game did not test the player at'

const hurtboxSchema = z.object({
  slot,
  from: step.describe('Step of the first value'),
  x: deltasOf("x of one end of the capsule's line", 10, 'level units', untested),
  y: deltasOf('y of that end, down', 10, 'level units', untested),
  lineX: deltasOf('x from that end to the other end', 10, 'level units', untested),
  lineY: deltasOf('y from that end to the other end, down', 10, 'level units', untested),
  radius: deltasOf('How far around the line the capsule reaches', 10, 'level units', untested),
})

const launchSchema = z.object({
  step: step.describe('Step of the hit'),
  attacker: z.number().int().nonnegative().describe('Player who hit, 0 when no player did'),
  victim: slot.describe('Player knocked back'),
  move: z.string().describe('The power in the game data that hit, such as `AxeAir`'),
  strength: z.number().describe('Length of the impulse the game hands on, to a tenth'),
  angle: z
    .number()
    .describe(
      'Direction of the impulse in degrees, to a tenth: 0 right, 90 up, 180 left, negative down. Up is against ' +
        "the level's y, which points down",
    ),
  stunMs: z.number().describe('Stun in ms, 16 a step. A few moves take 5 ms off, so it is not always whole steps'),
  di: z
    .string()
    .describe(
      'Directions held when the game turned the impulse by them, such as `up` or `down-left`. Empty when it ' +
        'did not, which is most hits',
    ),
  angleBeforeDi: z
    .number()
    .nullable()
    .describe(
      '`angle` before that turn, null without one. The game may still change the impulse after the turn (it ' +
        'scales a downward one by the move), so the difference is not always the turn alone',
    ),
})

const castSchema = z.object({
  step: step.describe('Step the move started'),
  player: slot.describe('Player who started it'),
  move: z.string().describe('The power in the game data, such as `LanceNeutral`'),
  powerId: z.number().int().nonnegative().describe("The power's id in the game data"),
  flags: z
    .number()
    .int()
    .min(0)
    .max(2 ** 32 - 1)
    .describe(
      "The game's flags for the move as it started: 32 bits as an unsigned whole number. The bits are not named yet",
    ),
  exhausted: z
    .boolean()
    .describe('True when the game started the spent version of a move, such as a recovery used again before landing'),
  parent: z
    .number()
    .int()
    .nonnegative()
    .nullable()
    .describe(
      'Index in `casts` of the earlier move this one follows up: the game asked that move for a follow-up just ' +
        'before this one started. Null for a move started on its own, or when that move was left out',
    ),
})

const hitboxRunSchema = z.object({
  player: slot.describe('Player whose move it is'),
  move: z.string().describe('The power in the game data, such as `BaseNeutralCombo`'),
  from: step.describe('Step of the first entry in `steps`'),
  steps: z
    .array(z.array(hitboxPartSchema))
    .describe(
      'One entry per step from `from`, in a row: the parts the game asked about at that step. A part whose numbers ' +
        'the parser could not read is left out, which can leave an empty step',
    ),
})

const trackSchema = z.object({
  slot,
  from: step.describe('Step of the first sample'),
  x: z.array(z.number()).describe('One sample every `positions.every` steps'),
  y: z.array(z.number()).describe('One sample every `positions.every` steps'),
})

export const replayTimelineSchema = z
  .object({
    version: z.literal(REPLAY_TIMELINE_VERSION),
    build: z.string().describe('Parser version'),
    patch: z.string().describe('Game patch'),
    stepMs: z.number().int().positive().describe('Length of a step in ms. Times here are in steps'),
    startStep: step.describe('Step the match starts'),
    endStep: step.describe('Step the match ends'),
    stepZeroTime: z
      .number()
      .nullable()
      .describe('Game clock at step 0 in ms, which times the respawn blink. Null from older parser versions'),
    events: z.array(replayTimelineEventSchema),
    positions: z
      .object({
        every: z.number().int().positive().describe('Steps between two samples'),
        slots: z.array(trackSchema),
      })
      .describe("Each player's feet in level units, y down"),
    state: z.array(timelineStateSchema),
    animations: z.array(animationNameSchema).describe('Player animations, by the index `state.animation` uses'),
    playerLooks: z
      .array(lookSchema)
      .describe('Skins, colours and weapon skins, by the index `state.look` uses. Empty from older parser versions'),
    objects: z
      .array(objectSchema)
      .describe('Projectiles, thrown weapons, items, pets and effects, in the order they appeared'),
    objectAnimations: z.array(animationNameSchema).describe('Object animations, by the index `objects.animation` uses'),
    objectLooks: z.array(lookSchema).describe('By the index `objects.look` uses'),
    stage: stageSchema.nullable().describe('The level as the game uses it. Null from older parser versions'),
    motion: z
      .array(motionSchema)
      .nullable()
      .describe(
        "Each player's place and velocity at every step. With `v` the velocity in level units per 1/24 s, a free " +
          'player moves `v × stepMs × 24 / 1000` level units a step, 0.384 v at 16 ms; a wall or a grab moves ' +
          'them otherwise. The lists end when the game stops listing a player, which can be before the match ' +
          'does. Null from older parser versions',
      ),
    hitboxes: z
      .array(hitboxRunSchema)
      .nullable()
      .describe(
        "Where players' moves reach: one entry per use of a move, over the steps in a row the game asked where " +
          "it reaches, in the order they started. Players' own moves only, not companions'. A part of a kind the " +
          'game never asks about is left out. Null from older parser versions',
      ),
    hurtboxes: z
      .array(hurtboxSchema)
      .nullable()
      .describe(
        'Where each player can be hit: a capsule, every point within `radius` of the line from `x, y` to ' +
          '`x + lineX, y + lineY`. The game works one out only when an area comes near the player, mostly a ' +
          'move, so most steps are null: untested, not without a hurtbox. The first test at a step counts. The ' +
          'lists end when the game stops listing a player. Null from older parser versions',
      ),
    launches: z
      .array(launchSchema)
      .nullable()
      .describe(
        'Each hit that knocked a player back, in step order. Hits that dealt no damage are here too, though ' +
          '`events` leaves them out. Drift from holding a direction in hitstun is in `motion`. Null from older ' +
          'parser versions',
      ),
    casts: z
      .array(castSchema)
      .nullable()
      .describe(
        'Each move a player started, in step order: attacks, and the jumps, dashes and landings the game also runs ' +
          'as moves. Null from older parser versions',
      ),
  })
  .meta({ id: 'ReplayTimeline' })

export type ReplayTimelineContract = z.infer<typeof replayTimelineSchema>
export type ReplayTimelineEventContract = z.infer<typeof replayTimelineEventSchema>
