import type { Timeline } from '@brawltome/replay-player'
import { z } from 'zod'

// the timeline the site serves for playing a match back (the replays module's trimmed timeline), read into the shape
// @brawltome/replay-player draws from. a timeline of another shape is refused, and the page plays without legends

type PlayerTracks = Timeline['state'][string]
type Position = Timeline['positions'][string]
type LineObject = NonNullable<Timeline['objects']>[number]

function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// a long match has thousands of samples per track, so the tracks, positions and objects are checked for their shape
// only, not sample by sample
const playerTracksSchema = z.custom<PlayerTracks>(isObject)
const positionSchema = z.custom<Position>((value) => typeof value === 'number' || isObject(value))
const lineObjectSchema = z.custom<LineObject>(isObject)

const playbackSchema = z.object({
  stepMs: z.number().positive(),
  startStep: z.number().int(),
  endStep: z.number().int(),
  stepZeroTime: z.number().nullable(),
  animations: z.array(z.tuple([z.string(), z.string()])),
  objectAnimations: z.array(z.tuple([z.string(), z.string()])),
  objects: z.array(lineObjectSchema),
  positions: z.object({ every: z.number().positive() }).catchall(positionSchema),
  state: z.record(z.string(), playerTracksSchema),
})

/** Reads a fetched playback timeline; throws when it isn't one. */
export function readPlaybackTimeline(value: unknown): Timeline {
  const parsed = playbackSchema.safeParse(value)

  if (!parsed.success) {
    throw new Error(`read playback timeline: ${parsed.error.message}`)
  }

  const { stepZeroTime, ...timeline } = parsed.data

  // the player tints players only in a line whose clock at step 0 is known, and tells that by the field being there
  return stepZeroTime === null ? timeline : { ...timeline, stepZeroTime }
}

/** Fetches and reads a match's playback timeline from the site; the browser unpacks the gzip itself. */
export async function fetchPlaybackTimeline(path: string, signal: AbortSignal): Promise<Timeline> {
  const response = await fetch(path, { signal })

  if (!response.ok) {
    throw new Error(`load playback timeline ${path}: HTTP ${response.status}`)
  }

  return readPlaybackTimeline(await response.json())
}

/** The timeline's step at a time of the page's clock, which counts from the match's first step; fractional between steps. */
export function stepAt(timeline: Timeline, timeMs: number): number {
  return timeline.startStep + timeMs / (timeline.stepMs ?? 16)
}
