import { gainOf } from './curve'
import type { Files } from './files'
import type { MusicPart, MusicPlay } from './library'
import type { Mixer } from './mixer'

export type Music = {
  // starts the music once its files are there, and lines up the next part before the last one ends. once a frame
  update: () => void
  stop: (fadeSec: number) => void
}

// a part is lined up this long before it starts, longer than a slow frame takes
const AHEAD_SEC = 1

type MusicOptions = { context: BaseAudioContext; mixer: Mixer; files: Files; play: MusicPlay }

// partAfter is the part that follows one played so many times, or nothing after the last
function partAfter(parts: MusicPart[], at: number, timesPlayed: number): number | undefined {
  const { loops } = parts[at] ?? { loops: 1 }
  const isRepeated = loops === 0 || timesPlayed < loops

  if (isRepeated) {
    return at
  }

  return at + 1 < parts.length ? at + 1 : undefined
}

// createMusic plays the level's music at its own speed, whatever speed the match plays at
export function createMusic({ context, mixer, files, play }: MusicOptions): Music {
  const output = new GainNode(context)
  const sources = new Set<AudioBufferSourceNode>()
  let next: { part: number; timesPlayed: number; atSec: number } | undefined = { part: 0, timesPlayed: 0, atSec: 0 }
  let hasStarted = false

  output.connect(mixer.inputOf(play.bus))

  const startPart = (buffer: AudioBuffer, volumeDb: number, atSec: number) => {
    const source = new AudioBufferSourceNode(context, { buffer })
    const volume = new GainNode(context, { gain: gainOf(volumeDb) })

    sources.add(source)

    source.addEventListener('ended', () => {
      sources.delete(source)
      volume.disconnect()
    })

    source.connect(volume).connect(output)
    source.start(atSec)
  }

  const update = () => {
    files.prepare(
      'music',
      play.parts.map((part) => part.file),
    )

    while (next && (!hasStarted || next.atSec < context.currentTime + AHEAD_SEC)) {
      const part = play.parts[next.part]
      const buffer = part && files.ready(part.file)

      if (!part || !buffer) {
        return
      }

      // late when its file came late
      const atSec = Math.max(next.atSec, context.currentTime)
      const timesPlayed = next.timesPlayed + 1
      const following = partAfter(play.parts, next.part, timesPlayed)
      const followingEntryMs = play.parts[following ?? 0]?.entryMs ?? 0

      startPart(buffer, part.volumeDb, atSec)
      hasStarted = true

      next =
        following === undefined
          ? undefined
          : {
              part: following,
              timesPlayed: following === next.part ? timesPlayed : 0,
              atSec: atSec + (part.exitMs - followingEntryMs) / 1000,
            }
    }
  }

  const stop = (fadeSec: number) => {
    const now = context.currentTime

    next = undefined
    files.prepare('music', [])
    output.gain.setValueAtTime(output.gain.value, now)
    output.gain.linearRampToValueAtTime(0, now + fadeSec)

    for (const source of sources) {
      source.stop(now + fadeSec)
    }
  }

  return { update, stop }
}
