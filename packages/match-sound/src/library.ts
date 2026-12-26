// the library of the game's sounds, as brawlhalla-anims' scripts/sounds.ts writes it: web audio files, and an index from
// the game's sound events to them

// a random pick from a range, a new one each time a sound plays
type Range = [number, number]

export type FilePlay = {
  file: string
  bus: number
  volumeDb: number
  volumeRangeDb?: Range
  pitchCents?: number
  pitchRangeCents?: Range
  // 0 leaves the sound as it is, 100 takes everything away
  lowPass?: number
  highPass?: number
  delayMs?: number
  delayRangeMs?: Range
  // 0 plays it until it is stopped
  loops?: number
  // the part that repeats, when that isn't the whole file
  loopMs?: Range
  // how loud it is by how hard the hit is: lists of [strength, factor], straight between them, all multiplied
  byStrength?: Array<Array<[number, number]>>
}

export type SeriesPlay = {
  series: SoundPlay[]
  isRandom: boolean
  // 0 repeats it until it is stopped
  loops: number
  everyMs?: number
  crossfadeMs?: number
  gapMs?: number
}

// what an event plays: one file, one of a few at random or in turn, several at once, or a list one after another
export type SoundPlay =
  | FilePlay
  | { pick: SoundPlay[]; avoidRepeat: number }
  | { turn: SoundPlay[] }
  | { together: SoundPlay[] }
  | SeriesPlay

// one file of the level's music. the next one's entry comes at this one's exit, and what is left of this one plays on
// under it. loops 0 repeats it until the music stops
export type MusicPart = { file: string; volumeDb: number; entryMs: number; exitMs: number; loops: number }
export type MusicPlay = { parts: MusicPart[]; bus: number }

export type EventPlay = {
  play: SoundPlay
  // how often it plays, of 1. always when left out
  chance?: number
  delayMs?: number
  delayRangeMs?: Range
  fadeInMs?: number
}

// EventStop ends the sounds of another event, or only these files of it
export type EventStop = { event: number; fadeMs?: number; files?: string[] }

export type SoundEvent = {
  plays?: EventPlay[]
  music?: MusicPlay
  stops?: EventStop[]
}

export type SoundBus = {
  parent?: number
  volumeDb: number
  // the buses that go down while anything plays on this one
  ducks?: Array<{ bus: number; volumeDb: number; fadeOutMs: number; fadeInMs: number }>
  // this one goes down by how loud another one is
  follows?: Array<{ bus: number; attackSec: number; releaseSec: number; factorByDb: Array<[number, number]> }>
}

export type SoundIndex = {
  version: 1
  events: Record<string, SoundEvent>
  buses: Record<string, SoundBus>
}

// the index is this repo's own file, so its version stands for its shape
export function isSoundIndex(value: unknown): value is SoundIndex {
  return typeof value === 'object' && value !== null && 'version' in value && value.version === 1
}

// soundEventId is the library's number for one of the game's event names: the 32-bit FNV-1 hash of its lowercase letters
export function soundEventId(name: string): number {
  let hash = 2_166_136_261

  for (const letter of new TextEncoder().encode(name.toLowerCase())) {
    hash = (Math.imul(hash, 16_777_619) ^ letter) >>> 0
  }

  return hash
}

// filesOf lists every file an event can play
export function filesOf(event: SoundEvent): string[] {
  const played = (event.plays ?? []).flatMap(({ play }) => filesOfPlay(play))
  const music = event.music?.parts.map((part) => part.file) ?? []

  return [...played, ...music]
}

function filesOfPlay(play: SoundPlay): string[] {
  return 'file' in play ? [play.file] : partsOf(play).flatMap(filesOfPlay)
}

function partsOf(play: Exclude<SoundPlay, FilePlay>): SoundPlay[] {
  if ('pick' in play) {
    return play.pick
  }

  if ('turn' in play) {
    return play.turn
  }

  return 'together' in play ? play.together : play.series
}
