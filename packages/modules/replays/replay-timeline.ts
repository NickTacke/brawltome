import type { ReplayTimelineContract } from '@brawltome/contracts'
import { REPLAY_TIMELINE_VERSION, replayTimelineSchema } from '@brawltome/contracts'
import { z } from 'zod'
import { REPLAY_TIMELINE_TRIM, replayTimelineKey } from './domain/keys'
import { readReplayLine } from './domain/line'
import { playerSlotsOf, seriesOf, step, trackSchema } from './domain/line-timeline'
import { readEvents } from './domain/replay-events'
import { findStoredLine } from './extracts'
import { noteOpened } from './match-expiry'
import type { ReplaysDeps } from './model'
import { gzipJson, readStoredLine } from './stored-json'

// the replay api's full timeline for one replay: everything the line's timeline says about the match, the animations,
// looks and game objects included, so a site can play a match back without a parser. the schemas below read the line
// as bh-native writes it; the contract says what leaves BrawlTome

const index = z.number().int().nonnegative()

const animationRunsSchema = z.array(z.tuple([step, index.nullable(), z.number(), z.number()])).default([])

// the game's input is a set of 32 bits, so a sample with the top bit set may come as a negative number
const inputSchema = z
  .number()
  .int()
  .min(-(2 ** 31))
  .max(2 ** 32 - 1)

const stateSchema = z.object({
  status: seriesOf(z.string()),
  damage: seriesOf(z.number()),
  stocks: seriesOf(z.number().int()),
  weapon: seriesOf(z.string()),
  move: seriesOf(z.string()),
  facingRight: seriesOf(z.boolean()),
  inAir: seriesOf(z.boolean()),
  onWall: seriesOf(z.boolean()),
  hitstun: seriesOf(z.boolean()),
  dodging: seriesOf(z.boolean()),
  gravityCancel: seriesOf(z.boolean()),
  airJumpsUsed: seriesOf(z.number().int()),
  invulnerable: seriesOf(z.boolean()),
  afterRespawn: seriesOf(z.boolean()),
  lastHit: seriesOf(step),
  input: seriesOf(inputSchema),
  animation: animationRunsSchema,
  look: seriesOf(index),
  order: seriesOf(index),
})

const animationNamesSchema = z.array(z.tuple([z.string(), z.string()])).default([])

// custom art is [file, name, art type], with true after it for a right-side art
const lookSchema = z.object({
  customArt: z.array(z.tuple([z.string(), z.string(), z.number().int()], z.boolean())).default([]),
  colorSwaps: z.array(z.tuple([z.number().int(), z.number().int(), z.number().int()])).default([]),
})

const objectSchema = z.object({
  from: step,
  to: step,
  owner: z.number().int().nullable(),
  follows: z.number().int().optional(),
  file: z.string(),
  class: z.string(),
  look: index.optional(),
  behind: z.boolean().optional(),
  order: seriesOf(index),
  animation: animationRunsSchema,
  transform: z.array(z.tuple([step, z.number(), z.number(), z.number(), z.number(), z.number(), z.number()])),
  alpha: seriesOf(z.number()),
  tint: z.tuple([z.number().int(), z.number().int(), z.number()]).optional(),
})

const timelineSchema = z.object({
  stepMs: z.number().int().positive(),
  startStep: step,
  endStep: step,
  stepZeroTime: z.number().optional(),
  inputBits: z.record(z.string(), z.number().int()).optional(),
  events: z.array(z.unknown()),
  state: z.record(z.string(), stateSchema),
  positions: z.object({ every: z.number().int().positive() }).catchall(trackSchema),
  animations: animationNamesSchema,
  playerLooks: z.array(lookSchema).default([]),
  objects: z.array(objectSchema).default([]),
  objectAnimations: animationNamesSchema,
  objectLooks: z.array(lookSchema).default([]),
  // these leave as bh-native writes them (motion and hurtboxes keyed by slot), so the contract reads them, each on
  // its own
  stage: z.unknown().optional(),
  motion: z.unknown().optional(),
  hitboxes: z.unknown().optional(),
  hurtboxes: z.unknown().optional(),
  launches: z.unknown().optional(),
  casts: z.unknown().optional(),
  shakes: z.unknown().optional(),
  sidekicks: z.unknown().optional(),
  sounds: z.unknown().optional(),
})

type Timeline = z.infer<typeof timelineSchema>
type Look = z.infer<typeof lookSchema>
type LineObject = z.infer<typeof objectSchema>

export type ReadReplayTimeline =
  | { status: 'done'; gzipped: Uint8Array }
  | { status: 'not-done' }
  // a custom room read by a build of bh-native that recorded no timeline for one
  | { status: 'no-timeline' }

export type OwnField =
  | 'stage'
  | 'motion'
  | 'hitboxes'
  | 'hurtboxes'
  | 'launches'
  | 'casts'
  | 'shakes'
  | 'sidekicks'
  | 'sounds'

type EntryField = 'hitboxes' | 'launches' | 'casts' | 'shakes' | 'sidekicks' | 'sounds'

export type Dropped =
  // a field the line has that doesn't fit the contract, which goes out as null
  | { kind: 'field'; field: OwnField }
  // hitbox parts, launches, casts, shakes, sidekicks or sounds left out one by one; isEmptied when a list that had some
  // comes out with none
  | { kind: 'entries'; field: EntryField; count: number; isEmptied: boolean }

// null for a line without a timeline; throws for a line of a replay that didn't play. onDropped hears of what the
// line has that doesn't fit the contract and is left out
export function trimReplayTimeline(
  raw: unknown,
  build: string,
  onDropped: (dropped: Dropped) => void = () => undefined,
): ReplayTimelineContract | null {
  const line = readReplayLine(raw)

  if (!line.played) {
    throw new Error(`trim replay timeline: the replay didn't play (bh-native exit ${line.exit})`)
  }

  const { timeline } = z.object({ timeline: timelineSchema.optional() }).parse(raw)

  if (!timeline) {
    return null
  }

  const trimmed = {
    version: REPLAY_TIMELINE_VERSION,
    build,
    patch: line.patch,
    stepMs: timeline.stepMs,
    startStep: timeline.startStep,
    endStep: timeline.endStep,
    stepZeroTime: timeline.stepZeroTime ?? null,
    events: readEvents(timeline.events, line),
    positions: positionsOf(timeline.positions),
    state: stateOf(timeline),
    animations: timeline.animations.map(animationNameOf),
    playerLooks: timeline.playerLooks.map(lookOf),
    objects: timeline.objects.map(objectOf),
    objectAnimations: timeline.objectAnimations.map(animationNameOf),
    objectLooks: timeline.objectLooks.map(lookOf),
    ...ownFieldsOf(timeline, onDropped),
  }

  // the contract is what leaves BrawlTome, so it says what the timeline is, not the shapes above
  return replayTimelineSchema.parse(trimmed)
}

function ownFieldsOf(timeline: Timeline, onDropped: (dropped: Dropped) => void): Record<OwnField, unknown> {
  const readField = (field: OwnField, value: unknown) => readOnItsOwn(field, value, onDropped)

  return {
    stage: readField('stage', timeline.stage),
    motion: readField('motion', listedBySlot(timeline.motion)),
    hitboxes: readField('hitboxes', hitboxesWithoutBadParts(timeline.hitboxes, onDropped)),
    hurtboxes: readField('hurtboxes', listedBySlot(timeline.hurtboxes)),
    launches: readField('launches', entriesThatFit('launches', timeline.launches, onDropped)),
    casts: readField('casts', castsThatFit(timeline.casts, onDropped)),
    shakes: readField('shakes', entriesThatFit('shakes', timeline.shakes, onDropped)),
    sidekicks: readField('sidekicks', entriesThatFit('sidekicks', sidekicksOf(timeline.sidekicks), onDropped)),
    sounds: readField('sounds', soundsThatFit(timeline.sounds, onDropped)),
  }
}

// bh-native writes NaN as null, so one unreadable value can break a field's shape. only that field drops out then,
// as null, not the whole timeline; the timeline's own parse types what is left
function readOnItsOwn(field: OwnField, value: unknown, onDropped: (dropped: Dropped) => void): unknown {
  if (value === undefined || value === null) {
    return null
  }

  const read = replayTimelineSchema.shape[field].safeParse(value)

  if (!read.success) {
    onDropped({ kind: 'field', field })

    return null
  }

  return read.data
}

function tellOfDroppedEntries(
  field: EntryField,
  counts: { before: number; dropped: number; isEmptied: boolean },
  onDropped: (dropped: Dropped) => void,
): void {
  if (counts.before === 0 || counts.dropped === 0) {
    return
  }

  onDropped({ kind: 'entries', field, count: counts.dropped, isEmptied: counts.isEmptied })
}

const hitboxRunsLineSchema = z.array(z.object({ from: step, steps: z.array(z.array(z.array(z.unknown()))) }).loose())

const isFiniteNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value)

// a match has thousands of parts, and bh-native writes a NaN as null: such a part drops out on its own. a step left
// empty in a run stays as [] so the steps after it keep their place; one at either end goes, and so does a run left
// with no steps
function hitboxesWithoutBadParts(hitboxes: unknown, onDropped: (dropped: Dropped) => void): unknown {
  const read = hitboxRunsLineSchema.safeParse(hitboxes)

  if (!read.success) {
    return hitboxes
  }

  const runs = read.data.flatMap((run) => {
    const steps = run.steps.map((parts) => parts.filter((part) => part.every(isFiniteNumber)))
    const first = steps.findIndex((parts) => parts.length > 0)

    if (first === -1) {
      return []
    }

    const last = steps.findLastIndex((parts) => parts.length > 0)

    return [{ ...run, from: run.from + first, steps: steps.slice(first, last + 1) }]
  })

  const dropped = partCountOf(read.data) - partCountOf(runs)
  const counts = { before: read.data.length, dropped, isEmptied: runs.length === 0 }

  tellOfDroppedEntries('hitboxes', counts, onDropped)

  return runs
}

function partCountOf(runs: Array<{ steps: unknown[][] }>): number {
  return runs.reduce((count, run) => count + run.steps.flat().length, 0)
}

const entrySchemas = {
  launches: replayTimelineSchema.shape.launches.unwrap().element,
  shakes: replayTimelineSchema.shape.shakes.unwrap().element,
  sidekicks: replayTimelineSchema.shape.sidekicks.unwrap().element,
}

// one entry that doesn't fit, such as a launch whose strength bh-native wrote as null, drops out on its own, not the
// whole list
function entriesThatFit(
  field: keyof typeof entrySchemas,
  entries: unknown,
  onDropped: (dropped: Dropped) => void,
): unknown {
  if (!Array.isArray(entries)) {
    return entries
  }

  const kept = entries.filter((entry) => entrySchemas[field].safeParse(entry).success)
  const counts = { before: entries.length, dropped: entries.length - kept.length, isEmptied: kept.length === 0 }

  tellOfDroppedEntries(field, counts, onDropped)

  return kept
}

const sidekicksLineSchema = z.array(z.object({ look: z.unknown(), tint: z.unknown() }).partial().loose())

// the line leaves out a look and a tint there is none of
function sidekicksOf(sidekicks: unknown): unknown {
  const read = sidekicksLineSchema.safeParse(sidekicks)

  if (!read.success) {
    return sidekicks
  }

  return read.data.map((sidekick) => ({ ...sidekick, look: sidekick.look ?? null, tint: sidekick.tint ?? null }))
}

const castSchema = replayTimelineSchema.shape.casts.unwrap().element

type Cast = z.infer<typeof castSchema>

// one cast that doesn't fit drops out on its own. a parent is an index into the casts, so each kept cast's parent is
// counted again among the kept ones; one that names a dropped cast, or no cast before it, comes out null. the parser
// writes no such parent (none in its first reparsed lines), so only dropped casts are logged
function castsThatFit(casts: unknown, onDropped: (dropped: Dropped) => void): unknown {
  if (!Array.isArray(casts)) {
    return casts
  }

  const keptIndexOf = new Map<number, number>()
  const kept: Cast[] = []

  casts.forEach((cast, index) => {
    const read = castSchema.safeParse(cast)

    if (!read.success) {
      return
    }

    const parent = read.data.parent === null ? null : (keptIndexOf.get(read.data.parent) ?? null)

    keptIndexOf.set(index, kept.length)
    kept.push({ ...read.data, parent })
  })

  const counts = { before: casts.length, dropped: casts.length - kept.length, isEmptied: kept.length === 0 }

  tellOfDroppedEntries('casts', counts, onDropped)

  return kept
}

const soundsLineSchema = z.object({ names: z.array(z.string()), played: z.array(z.unknown()) })

const soundLineSchema = z.tuple([
  step,
  index,
  z.number().nonnegative().nullable().optional(),
  step.nullable().optional(),
])

type PlayedSound = NonNullable<ReplayTimelineContract['sounds']>['played'][number]

// the line leaves out a strength and a stop there is none of. one sound that doesn't fit, or that names none of the
// names, drops out on its own
function soundsThatFit(sounds: unknown, onDropped: (dropped: Dropped) => void): unknown {
  const read = soundsLineSchema.safeParse(sounds)

  if (!read.success) {
    return sounds
  }

  const { names, played } = read.data

  const kept = played.flatMap((entry): PlayedSound[] => {
    const sound = soundLineSchema.safeParse(entry)

    if (!sound.success || sound.data[1] >= names.length) {
      return []
    }

    const [at, name, strength, stopStep] = sound.data

    return [[at, name, strength ?? null, stopStep ?? null]]
  })

  const counts = { before: played.length, dropped: played.length - kept.length, isEmptied: kept.length === 0 }

  tellOfDroppedEntries('sounds', counts, onDropped)

  return { names, played: kept }
}

const bySlotLineSchema = z.record(z.string(), z.record(z.string(), z.unknown()))

// the line keys motion and hurtboxes by player slot like positions; the contract lists them with the slot in each
// entry
function listedBySlot(bySlot: unknown): unknown {
  const read = bySlotLineSchema.safeParse(bySlot)

  if (!read.success) {
    return bySlot
  }

  return playerSlotsOf(read.data)
}

function positionsOf(positions: Timeline['positions']): ReplayTimelineContract['positions'] {
  const { every, ...tracks } = positions

  return { every, slots: playerSlotsOf(tracks) }
}

function stateOf(timeline: Timeline): ReplayTimelineContract['state'] {
  const buttons = buttonNamesOf(timeline.inputBits)

  return playerSlotsOf(timeline.state).map((series) => {
    const input = series.input.map(([at, bits]): [number, string[]] => [at, buttons(bits)])

    return { ...series, input }
  })
}

// the buttons a sample holds, by the names the line's inputBits gives each bit, in the order of their bits. a set bit
// the map doesn't name, or every bit of a line without one, is named by its value
function buttonNamesOf(inputBits: Record<string, number> | undefined): (bits: number) => string[] {
  const names = new Map(Object.entries(inputBits ?? {}).map(([name, bit]) => [bit >>> 0, name]))

  return (bits) => {
    const held: string[] = []

    for (let bit = 1, rest = bits >>> 0; rest !== 0; bit *= 2, rest = Math.floor(rest / 2)) {
      if (rest % 2 === 1) {
        held.push(names.get(bit) ?? `bit${bit}`)
      }
    }

    return held
  }
}

function animationNameOf([animationClass, name]: [string, string]) {
  return { class: animationClass, name }
}

function lookOf(look: Look): ReplayTimelineContract['playerLooks'][number] {
  const customArt = look.customArt.map(([file, name, artType, right]) => ({
    file,
    name,
    artType,
    right: right === true,
  }))

  const colorSwaps = look.colorSwaps.map(([from, to, artType]) => ({ from, to, artType }))

  return { customArt, colorSwaps }
}

function objectOf(object: LineObject): ReplayTimelineContract['objects'][number] {
  return {
    from: object.from,
    to: object.to,
    owner: object.owner,
    follows: object.follows ?? null,
    file: object.file,
    class: object.class,
    look: object.look ?? null,
    behind: object.behind ?? false,
    order: object.order,
    animation: object.animation,
    transform: object.transform,
    alpha: object.alpha,
    tint: object.tint ?? null,
  }
}

// gzipped JSON, trimmed from the stored line on the first read and kept per build
export async function readReplayTimeline(
  deps: Pick<ReplaysDeps, 'database' | 'objectStore' | 'logger'>,
  digest: string,
): Promise<ReadReplayTimeline> {
  // first, so the cleanup can't take the line away once it is found
  await noteOpened(deps.database.sql, digest, 'watched')

  const stored = await findStoredLine(deps.database.sql, digest)

  if (!stored) {
    return { status: 'not-done' }
  }

  const gzipped = await readTrimmedTimeline(deps, { digest, build: stored.build, lineKey: stored.lineKey })

  return gzipped ? { status: 'done', gzipped } : { status: 'no-timeline' }
}

export type TimelineLine = { digest: string; build: string; lineKey: string }

// the timeline of one stored line, trimmed on the first read and kept per build; null when the line has none
export async function readTrimmedTimeline(
  deps: Pick<ReplaysDeps, 'objectStore' | 'logger'>,
  line: TimelineLine,
): Promise<Uint8Array | null> {
  const key = replayTimelineKey(line.digest, line.build, REPLAY_TIMELINE_TRIM)
  const kept = await deps.objectStore.get(key)

  if (kept) {
    return kept
  }

  // a line without a timeline is small, so reading it again on each request costs little
  const logDropped = droppedLogger(deps.logger, { digest: line.digest, build: line.build })
  const timeline = trimReplayTimeline(await readStoredLine(deps.objectStore, line.lineKey), line.build, logDropped)

  if (!timeline) {
    return null
  }

  const gzipped = gzipJson(timeline)

  await deps.objectStore.put(key, gzipped, 'application/gzip')

  return gzipped
}

// a partner reads a null field as an older parser, a missing launch as no hit and a missing cast as no move, so what
// is left out is logged
function droppedLogger(logger: ReplaysDeps['logger'], line: { digest: string; build: string }) {
  return (dropped: Dropped) => {
    if (dropped.kind === 'field') {
      logger.error('replays.timeline.field_dropped', undefined, { ...line, field: dropped.field })

      return
    }

    logger.error('replays.timeline.entries_dropped', undefined, { ...line, field: dropped.field, count: dropped.count })

    if (dropped.isEmptied) {
      logger.error('replays.timeline.field_emptied', undefined, { ...line, field: dropped.field })
    }
  }
}
