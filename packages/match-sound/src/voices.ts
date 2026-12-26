import { gainOf, valueAt } from './curve'
import type { EventPlay, FilePlay, SeriesPlay, SoundEvent, SoundPlay } from './library'

// one file to play, with everything random and everything about the hit settled
export type Voice = {
  file: string
  bus: number
  gain: number
  // how fast it plays, which is its pitch
  rate: number
  lowPass: number
  highPass: number
  delaySec: number
  fadeInSec: number
  // how often it plays, 0 until it is stopped
  loops: number
  // the part that repeats, in seconds; the whole file when left out
  loop?: { start: number; end: number }
}

// how hard the game takes a hit to be when it doesn't say
const DEFAULT_STRENGTH = 50

// a list that repeats until it is stopped is laid out this far ahead, longer than the game lets one go on
const LONGEST_SERIES_SEC = 60

export type ChooserOptions = {
  random?: () => number
  // how long a file plays, for lists that wait for one to end
  durationSecOf: (file: string) => number
}

// createChooser settles which of an event's files play. it remembers what it picked, as the game doesn't play the same
// one twice in a row
export function createChooser({ random = Math.random, durationSecOf }: ChooserOptions) {
  const recent = new WeakMap<object, number[]>()
  const turns = new WeakMap<object, number>()

  const within = (range: [number, number] | undefined) => (range ? range[0] + (range[1] - range[0]) * random() : 0)

  const pickFrom = (play: { pick: SoundPlay[]; avoidRepeat: number }): SoundPlay[] => {
    const last = recent.get(play) ?? []
    const fresh = play.pick.map((_, index) => index).filter((index) => !last.includes(index))
    const chosen = fresh[Math.floor(random() * fresh.length)] ?? 0
    const kept = Math.min(play.avoidRepeat, play.pick.length - 1)

    recent.set(play, kept > 0 ? [...last, chosen].slice(-kept) : [])

    return play.pick.slice(chosen, chosen + 1)
  }

  const takeTurn = (play: { turn: SoundPlay[] }): SoundPlay[] => {
    const turn = turns.get(play) ?? 0

    turns.set(play, (turn + 1) % play.turn.length)

    return play.turn.slice(turn, turn + 1)
  }

  const fileVoice = (play: FilePlay, strength: number): Voice => {
    const byStrength = (play.byStrength ?? []).reduce((gain, points) => gain * valueAt(points, strength), 1)
    const cents = (play.pitchCents ?? 0) + within(play.pitchRangeCents)

    return {
      file: play.file,
      bus: play.bus,
      gain: gainOf(play.volumeDb + within(play.volumeRangeDb)) * byStrength,
      rate: 2 ** (cents / 1200),
      lowPass: play.lowPass ?? 0,
      highPass: play.highPass ?? 0,
      delaySec: ((play.delayMs ?? 0) + within(play.delayRangeMs)) / 1000,
      fadeInSec: 0,
      loops: play.loops ?? 1,
      ...(play.loopMs && { loop: { start: play.loopMs[0] / 1000, end: play.loopMs[1] / 1000 } }),
    }
  }

  const seriesVoices = (play: SeriesPlay, strength: number): Voice[] => {
    const voices: Voice[] = []
    const rounds = play.loops === 0 ? Infinity : play.loops
    let startSec = 0

    for (let round = 0; round < rounds && startSec < LONGEST_SERIES_SEC; round++) {
      const before = startSec

      for (const part of play.isRandom ? shuffled(play.series, random) : play.series) {
        const own = voicesOf(part, strength)

        const lengthSec = Math.max(
          0,
          ...own.map((voice) => voice.delaySec + lengthSecOf(voice, durationSecOf(voice.file))),
        )

        const untilNextMs = play.everyMs ?? lengthSec * 1000 + (play.gapMs ?? 0) - (play.crossfadeMs ?? 0)

        voices.push(...own.map((voice) => ({ ...voice, delaySec: voice.delaySec + startSec })))
        startSec += untilNextMs / 1000
      }

      // a list that takes no time would never end
      if (startSec <= before) {
        break
      }
    }

    return voices
  }

  const voicesOf = (play: SoundPlay, strength: number): Voice[] => {
    if ('file' in play) {
      const voice = fileVoice(play, strength)

      return voice.gain > 0 ? [voice] : []
    }

    if ('series' in play) {
      return seriesVoices(play, strength)
    }

    if ('together' in play) {
      return play.together.flatMap((part) => voicesOf(part, strength))
    }

    const chosen = 'pick' in play ? pickFrom(play) : takeTurn(play)

    return chosen.flatMap((part) => voicesOf(part, strength))
  }

  const eventVoices = ({ play, chance = 1, delayMs = 0, delayRangeMs, fadeInMs = 0 }: EventPlay, strength: number) => {
    if (chance < 1 && random() >= chance) {
      return []
    }

    const startSec = (delayMs + within(delayRangeMs)) / 1000

    return voicesOf(play, strength).map((voice) => ({
      ...voice,
      delaySec: voice.delaySec + startSec,
      fadeInSec: fadeInMs / 1000,
    }))
  }

  return {
    choose(event: SoundEvent, strength: number = DEFAULT_STRENGTH): Voice[] {
      return (event.plays ?? []).flatMap((play) => eventVoices(play, strength))
    },
  }
}

// lengthSecOf is how long a voice plays. one that repeats until it is stopped counts once
export function lengthSecOf({ loops, loop, rate }: Voice, fileSec: number): number {
  const repeatedSec = loop ? loop.end - loop.start : fileSec

  return (fileSec + repeatedSec * Math.max(loops - 1, 0)) / rate
}

function shuffled<Item>(items: Item[], random: () => number): Item[] {
  return items
    .map((item) => ({ item, at: random() }))
    .sort((left, right) => left.at - right.at)
    .map(({ item }) => item)
}
