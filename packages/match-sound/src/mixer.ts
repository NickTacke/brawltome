import { decibelsOf, gainOf, valueAt } from './curve'
import type { SoundBus } from './library'
import type { Voice } from './voices'
import { lengthSecOf } from './voices'

type Bus = {
  id: number
  settings: SoundBus
  // where its sounds and the buses under it come in
  input: GainNode
  // turned down while another bus plays
  duck: GainNode
  // turned down by how loud another bus is
  follow: GainNode
  meter?: AnalyserNode
  playing: number
}

export type PlayingVoice = { stop: (fadeSec: number) => void }

export type Mixer = {
  play: (voice: Voice, buffer: AudioBuffer, onEnded?: () => void) => PlayingVoice
  // where a bus takes its sound, for the music, which keeps its own time
  inputOf: (bus: number) => AudioNode
  // a sound on a bus turns others down until the function this gives is called
  hold: (bus: number) => () => void
  // reads how loud the buses are. once a frame
  update: (elapsedSec: number) => void
}

const METER_SAMPLES = 2048

// short enough not to hear and long enough not to click
const SHORTEST_FADE_SEC = 0.01

// the game's own limiter on everything, so many sounds at once don't distort
const LIMIT = { threshold: -2, knee: 0, ratio: 10, attack: 0.003, release: 0.1 }

// createMixer builds the game's buses, which set how loud each kind of sound is and turn the music down under others
export function createMixer(context: BaseAudioContext, settings: Record<string, SoundBus>, output: AudioNode): Mixer {
  const limiter = new DynamicsCompressorNode(context, LIMIT)
  const buses = new Map<number, Bus>()

  limiter.connect(output)

  for (const [id, bus] of Object.entries(settings)) {
    buses.set(Number(id), busOf(context, Number(id), bus))
  }

  for (const bus of buses.values()) {
    const parent = buses.get(bus.settings.parent ?? 0)

    bus.input
      .connect(bus.duck)
      .connect(bus.follow)
      .connect(parent?.input ?? limiter)

    for (const { bus: followed } of bus.settings.follows ?? []) {
      const louder = buses.get(followed)

      if (louder && !louder.meter) {
        louder.meter = new AnalyserNode(context, { fftSize: METER_SAMPLES })
        louder.input.connect(louder.meter)
      }
    }
  }

  const inputOf = (id: number): AudioNode => buses.get(id)?.input ?? limiter

  const setDucks = (bus: Bus) => {
    for (const duck of bus.settings.ducks ?? []) {
      const ducked = buses.get(duck.bus)
      const isDown = bus.playing > 0
      const fadeSec = (isDown ? duck.fadeOutMs : duck.fadeInMs) / 1000

      ducked?.duck.gain.setTargetAtTime(isDown ? gainOf(duck.volumeDb) : 1, context.currentTime, fadeSec / 3)
    }
  }

  // a sound counts on its own bus and on those above it
  const hold = (id: number) => {
    const held = busesFrom(buses, id)

    for (const bus of held) {
      bus.playing += 1

      if (bus.playing === 1) {
        setDucks(bus)
      }
    }

    let isHeld = true

    return () => {
      if (!isHeld) {
        return
      }

      isHeld = false

      for (const bus of held) {
        bus.playing -= 1

        if (bus.playing === 0) {
          setDucks(bus)
        }
      }
    }
  }

  const play = (voice: Voice, buffer: AudioBuffer, onEnded?: () => void): PlayingVoice => {
    const startAt = context.currentTime + voice.delaySec
    const source = sourceOf(context, voice, buffer)
    const gain = new GainNode(context, { gain: voice.fadeInSec > 0 ? 0 : voice.gain })
    const release = hold(voice.bus)

    if (voice.fadeInSec > 0) {
      gain.gain.setValueAtTime(0, startAt)
      gain.gain.linearRampToValueAtTime(voice.gain, startAt + voice.fadeInSec)
    }

    const filtered = filtersOf(context, voice).reduce<AudioNode>((from, filter) => from.connect(filter), source)

    filtered.connect(gain).connect(inputOf(voice.bus))

    source.addEventListener('ended', () => {
      gain.disconnect()
      release()
      onEnded?.()
    })

    source.start(startAt)

    if (voice.loops > 1) {
      source.stop(startAt + lengthSecOf(voice, buffer.duration))
    }

    return {
      stop: (fadeSec) => {
        const now = context.currentTime
        const lengthSec = Math.max(fadeSec, SHORTEST_FADE_SEC)

        gain.gain.cancelScheduledValues(now)
        gain.gain.setValueAtTime(gain.gain.value, now)
        gain.gain.linearRampToValueAtTime(0, now + lengthSec)
        source.stop(now + lengthSec)
      },
    }
  }

  const levels = new Map<AnalyserNode, number>()
  const samples = new Float32Array(METER_SAMPLES)

  // how loud a bus is, rising and falling as slowly as the game's meter does
  const levelOf = (meter: AnalyserNode, attackSec: number, releaseSec: number, elapsedSec: number) => {
    meter.getFloatTimeDomainData(samples)

    const heard = Math.max(silenceDb, decibelsOf(samples.reduce((top, sample) => Math.max(top, Math.abs(sample)), 0)))
    const before = levels.get(meter) ?? silenceDb
    const slowSec = heard > before ? attackSec : releaseSec
    const level = heard + (before - heard) * (slowSec > 0 ? Math.exp(-elapsedSec / slowSec) : 0)

    levels.set(meter, level)

    return level
  }

  const update = (elapsedSec: number) => {
    for (const bus of buses.values()) {
      const { follows } = bus.settings

      if (!follows) {
        continue
      }

      const factor = follows.reduce((product, { bus: followed, attackSec, releaseSec, factorByDb }) => {
        const meter = buses.get(followed)?.meter

        return meter ? product * valueAt(factorByDb, levelOf(meter, attackSec, releaseSec, elapsedSec)) : product
      }, 1)

      bus.follow.gain.setTargetAtTime(factor, context.currentTime, 0.02)
    }
  }

  return { play, inputOf, hold, update }
}

const silenceDb = -96

function busOf(context: BaseAudioContext, id: number, settings: SoundBus): Bus {
  return {
    id,
    settings,
    input: new GainNode(context, { gain: gainOf(settings.volumeDb) }),
    duck: new GainNode(context),
    follow: new GainNode(context),
    playing: 0,
  }
}

function busesFrom(buses: Map<number, Bus>, id: number): Bus[] {
  const chain: Bus[] = []

  for (let bus = buses.get(id); bus; bus = buses.get(bus.settings.parent ?? 0)) {
    chain.push(bus)
  }

  return chain
}

function sourceOf(context: BaseAudioContext, voice: Voice, buffer: AudioBuffer): AudioBufferSourceNode {
  return new AudioBufferSourceNode(context, {
    buffer,
    playbackRate: voice.rate,
    loop: voice.loops !== 1,
    ...(voice.loop && { loopStart: voice.loop.start, loopEnd: voice.loop.end }),
  })
}

// the game's scale for a filter, 0 to 100, isn't documented in the open, so these are its ends with an even slide of
// pitch between them
const OPEN_HZ = 20_000
const CLOSED_HZ = 200
const LOWEST_HZ = 20

function filtersOf(context: BaseAudioContext, { lowPass, highPass }: Voice): BiquadFilterNode[] {
  const filters: BiquadFilterNode[] = []

  if (lowPass > 0) {
    const frequency = OPEN_HZ * (CLOSED_HZ / OPEN_HZ) ** (lowPass / 100)

    filters.push(new BiquadFilterNode(context, { type: 'lowpass', frequency }))
  }

  if (highPass > 0) {
    const frequency = LOWEST_HZ * (OPEN_HZ / LOWEST_HZ) ** (highPass / 100)

    filters.push(new BiquadFilterNode(context, { type: 'highpass', frequency }))
  }

  return filters
}
