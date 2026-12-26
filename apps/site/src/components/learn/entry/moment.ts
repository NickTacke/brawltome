// a second or two of a real match, cut to one string: only what is drawn of the two players in it
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { z } from 'zod'
import { momentUrl } from '../game-files'

const rectSchema = z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })

// the rest of it is the drawing's own to read
const timelineSchema = z.custom<ReplayTimelineInput>(
  (value) =>
    z
      .object({
        stepMs: z.number().positive(),
        startStep: z.number(),
        endStep: z.number(),
        positions: z.object({ slots: z.array(z.unknown()) }),
        state: z.array(z.unknown()),
      })
      .safeParse(value).success,
  'no timeline',
)

const momentSchema = z.object({
  match: z.string(),
  // when it starts in the match
  atMs: z.number(),
  // the steps of its first and last hit
  hits: z.tuple([z.number(), z.number()]),
  // whether they were stunned at each step between the two
  stun: z.array(z.boolean()),
  // the part of the level it shows
  view: rectSchema,
  // where its art is, from the game's address
  art: z.string(),
  // the animations in it, by the art's own numbers
  wanted: z.array(z.object({ slot: z.string().optional(), indexes: z.array(z.number()) })),
  timeline: timelineSchema,
})

export type Moment = z.infer<typeof momentSchema>

export async function loadMoment(gameUrl: string, id: string, signal: AbortSignal): Promise<Moment> {
  const url = momentUrl(gameUrl, id)
  const response = await fetch(url, { signal })

  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`)
  }

  const moment = momentSchema.safeParse(await response.json())

  if (!moment.success) {
    throw new Error(`${url} holds no moment: ${z.prettifyError(moment.error)}`)
  }

  return moment.data
}
