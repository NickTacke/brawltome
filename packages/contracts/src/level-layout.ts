import { z } from './zod'

// a stage as the game lays it out, in level units: the same shape brawlhalla-anims writes into its map files

const levelBoundsSchema = z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).strict()

// soft lines are the platforms a player can drop through
const levelSegmentSchema = z
  .object({ fromX: z.number(), fromY: z.number(), toX: z.number(), toY: z.number(), isSoft: z.boolean() })
  .strict()

// a piece of platform art: the file under the map route, where its top left goes, its drawn size and its turn in
// degrees about that corner. a negative width or height mirrors the image, which then reaches left of x or above y.
// a piece of a platform that moves is where the match starts it, and movement is that platform's place in movements
const levelArtSchema = z
  .object({
    file: z.string(),
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
    rotation: z.number(),
    movement: z.number().int().nonnegative().optional(),
  })
  .strict()

// one round of a moving platform's origin and turn in degrees, which repeats every periodMs. the keys are
// [ms, x, y, rotation], straight from one to the next: the first at 0, the last at periodMs
const levelMovementSchema = z
  .object({
    periodMs: z.number().positive(),
    keys: z.array(z.tuple([z.number(), z.number(), z.number(), z.number()])).min(2),
  })
  .strict()

export const levelLayoutSchema = z
  .object({
    camera: levelBoundsSchema,
    // a player who leaves this box is out
    killBounds: levelBoundsSchema,
    collisions: z.array(levelSegmentSchema),
    art: z.array(levelArtSchema),
    // a level where no art moves has none
    movements: z.array(levelMovementSchema).optional(),
    background: z.string().nullable(),
  })
  .strict()
  .meta({ id: 'LevelLayout' })

export type LevelBounds = z.infer<typeof levelBoundsSchema>
export type LevelSegment = z.infer<typeof levelSegmentSchema>
export type LevelArt = z.infer<typeof levelArtSchema>
export type LevelMovement = z.infer<typeof levelMovementSchema>
export type LevelLayout = z.infer<typeof levelLayoutSchema>
