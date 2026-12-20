import { attackEventSchema, dodgeEventSchema, hitEventSchema, koEventSchema } from './replay-api'
import { z } from './zod'

// everything in bh-native's timeline that describes a match: each step of every player and game object, the
// animations and looks they are drawn with, and the events. enough to play a match back and transcribe it without a
// parser. it keeps its own version like ReplayData, and a field is only ever added, so no schema here is strict

export const REPLAY_TIMELINE_VERSION = 1

const step = z.number().int().describe('Step of the match; a step lasts `stepMs` ms')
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

const jumpEventSchema = z.object({
  step,
  type: z.literal('jump'),
  player: slot,
  air: z.boolean().describe('An air jump'),
})

const plainEventSchema = z.object({
  step,
  type: z.enum(['dash', 'respawn']),
  player: slot,
})

const weaponEventSchema = z.object({
  step,
  type: z.enum(['pickup', 'throw', 'drop']),
  player: slot,
  weapon: z.string(),
})

export const replayTimelineEventSchema = z.union([
  attackEventSchema.extend({ step }),
  hitEventSchema.extend({ step, teamDamage: z.boolean().describe('A hit on a teammate') }),
  koEventSchema.extend({ step }),
  dodgeEventSchema.extend({ step, air: z.boolean() }),
  jumpEventSchema,
  plainEventSchema,
  weaponEventSchema,
])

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
  })
  .meta({ id: 'ReplayTimeline' })

export type ReplayTimelineContract = z.infer<typeof replayTimelineSchema>
export type ReplayTimelineEventContract = z.infer<typeof replayTimelineEventSchema>
