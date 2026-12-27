import type { Cue, MatchSounds } from './cues'
import { cuesOf } from './cues'
import type { Files } from './files'
import { createFiles } from './files'
import type { EventStop, SoundEvent, SoundIndex } from './library'
import { filesOf, isSoundIndex, soundEventId } from './library'
import type { Mixer, PlayingVoice } from './mixer'
import { createMixer } from './mixer'
import type { Music } from './music'
import { createMusic } from './music'
import type { Voice } from './voices'
import { createChooser } from './voices'

export type SoundSettings = {
  isOn: boolean
  hasMusic: boolean
  // 0 to 1
  volume: number
}

// the match as the page shows it at a frame
export type Moment = { step: number; endStep: number; stepMs: number; isPlaying: boolean; speed: number }

export type MatchSound = {
  // plays what the match reached since the last frame. once a frame, also while it stands still
  update: (moment: Moment) => void
  set: (settings: SoundSettings) => void
  // ends all of it and lets the audio go. a later update starts again
  close: () => void
}

export type MatchSoundOptions = {
  sounds: MatchSounds
  // the folder of the sound library
  libraryUrl: string
  settings: SoundSettings
  onError: (error: Error) => void
}

// above this the game's sounds only run into each other
const FASTEST_HEARD = 2
// a move of the clock longer than this much play is a jump, whose sounds aren't played
const LONGEST_FRAME_MS = 400
const DECODE_AHEAD_MS = 8000
const STOP_FADE_SEC = 0.25
const JUMP_FADE_SEC = 0.05
const END_FADE_SEC = 2
// the last knock-out sounds on after the match's last step
const AFTER_END_MS = 2000
// people hear loudness by its power, so half the slider is a quarter of the height
const loudnessOf = (volume: number) => volume ** 2

type Sounding = { event: number; stopStep: number | undefined; voices: Map<PlayingVoice, string> }

type Library = { index: SoundIndex; files: Files; mixer: Mixer; output: GainNode }

async function readIndex(url: string): Promise<SoundIndex> {
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`load the sound library ${url}: status ${response.status}`)
  }

  const index: unknown = await response.json()

  if (!isSoundIndex(index)) {
    throw new Error(`the sound library ${url} is of another version`)
  }

  return index
}

// createMatchSound plays a match's sounds along with its replay. nothing is loaded before the sound is on, and no audio
// is opened before the match plays, which a browser only allows after a press
export function createMatchSound(options: MatchSoundOptions): MatchSound {
  const cues = cuesOf(options.sounds)
  const eventIds = new Map(options.sounds.names.map((name) => [name, soundEventId(name)]))
  let settings = options.settings
  let context: AudioContext | undefined
  let library: Library | undefined
  let isLoading = false
  // a library that didn't load is asked for again once the sound is turned on again, not each frame
  let hasFailed = false
  // goes up each time it closes, so a library asked for before that is dropped
  let timesClosed = 0
  let music: Music | undefined
  let heardStep: number | undefined
  let heardAtMs = 0
  let hasEnded = false
  let lastMoment: Moment | undefined
  let sounding: Sounding[] = []

  const chooser = createChooser({ durationSecOf: (file) => library?.files.ready(file)?.duration ?? 0 })
  const eventOf = (name: string): SoundEvent | undefined => library?.index.events[eventIds.get(name) ?? 0]

  const musicPlay = () => options.sounds.names.map((name) => eventOf(name)?.music).find((play) => play !== undefined)

  const prepareAhead = (current: Library, { step, stepMs, speed }: Moment) => {
    const aheadSteps = (DECODE_AHEAD_MS * Math.max(speed, 1)) / stepMs
    const events = cues.between(step - 1, step + aheadSteps).map((cue) => eventOf(cue.name))
    const known = events.filter((event) => event !== undefined).filter((event) => !event.music)

    current.files.prepare('sounds', known.flatMap(filesOf))
  }

  // some browsers only let audio start when it is opened in the press that asked for it
  const openContext = (): AudioContext => {
    context ??= new AudioContext({ latencyHint: 'interactive' })

    return context
  }

  const open = async () => {
    const openedAt = timesClosed

    isLoading = true

    try {
      const index = await readIndex(`${options.libraryUrl}/index.json`)

      if (openedAt !== timesClosed) {
        return
      }

      const opened = openContext()
      const output = new GainNode(opened, { gain: loudnessOf(settings.volume) })
      const urlOf = (file: string) => `${options.libraryUrl}/files/${file}`

      output.connect(opened.destination)

      library = {
        index,
        output,
        files: createFiles({ context: opened, urlOf, onError: options.onError }),
        mixer: createMixer(opened, index.buses, output),
      }

      const events = options.sounds.names.map(eventOf).filter((event) => event !== undefined)

      library.files.fetch(events.filter((event) => !event.music).flatMap(filesOf))

      if (lastMoment) {
        prepareAhead(library, lastMoment)
      }
    } catch (error) {
      hasFailed = true
      options.onError(error instanceof Error ? error : new Error(String(error)))
    } finally {
      isLoading = false
    }
  }

  const stopAll = (fadeSec: number) => {
    for (const { voices } of sounding) {
      for (const voice of voices.keys()) {
        voice.stop(fadeSec)
      }
    }

    sounding = []
  }

  const startVoice = (entry: Sounding, voice: Voice, { files, mixer }: Library) => {
    const buffer = files.ready(voice.file)

    // a file that isn't there in time is left out, as a late hit sounds worse than none
    if (!buffer) {
      return
    }

    const playing = mixer.play(voice, buffer, () => entry.voices.delete(playing))

    entry.voices.set(playing, voice.file)
  }

  const stopEvent = ({ event, fadeMs = 0, files }: EventStop) => {
    for (const entry of sounding.filter(({ event: id }) => id === event)) {
      for (const [voice, file] of entry.voices) {
        if (!files || files.includes(file)) {
          voice.stop(fadeMs / 1000)
        }
      }
    }
  }

  const startCue = (cue: Cue, current: Library, lateMs: number) => {
    const event = eventOf(cue.name)

    if (!event || event.music) {
      return
    }

    for (const stop of event.stops ?? []) {
      stopEvent(stop)
    }

    const entry: Sounding = { event: eventIds.get(cue.name) ?? 0, stopStep: cue.stopStep, voices: new Map() }

    for (const voice of chooser.choose(event, cue.strength)) {
      startVoice(entry, { ...voice, delaySec: voice.delaySec + lateMs / 1000 }, current)
    }

    if (entry.voices.size > 0) {
      sounding.push(entry)
    }
  }

  const stopDue = (step: number) => {
    for (const { stopStep, voices } of sounding) {
      if (stopStep !== undefined && stopStep <= step) {
        for (const voice of voices.keys()) {
          voice.stop(STOP_FADE_SEC)
        }
      }
    }

    sounding = sounding.filter(
      ({ stopStep, voices }) => voices.size > 0 && !(stopStep !== undefined && stopStep <= step),
    )
  }

  const updateMusic = (current: Library) => {
    if (!settings.hasMusic) {
      music?.stop(STOP_FADE_SEC)
      music = undefined

      return
    }

    const play = musicPlay()

    if (!music && play && context) {
      music = createMusic({ context, mixer: current.mixer, files: current.files, play })
    }

    music?.update()
  }

  // the sounds between the last frame and this one, unless the clock jumped
  const playReached = (current: Library, moment: Moment, elapsedMs: number) => {
    const { step, stepMs, speed, endStep } = moment
    const from = heardStep ?? step - 1
    const movedMs = (step - from) * stepMs
    const isJump = movedMs < 0 || movedMs > Math.max(elapsedMs, LONGEST_FRAME_MS / 4) * speed + LONGEST_FRAME_MS

    if (isJump) {
      stopAll(JUMP_FADE_SEC)

      return
    }

    stopDue(step)

    for (const cue of cues.between(from, step)) {
      startCue(cue, current, 0)
    }

    if (step < endStep) {
      hasEnded = false

      return
    }

    if (!hasEnded) {
      hasEnded = true

      for (const cue of cues.between(step, step + AFTER_END_MS / stepMs)) {
        startCue(cue, current, (cue.step - step) * stepMs)
      }

      music?.stop(END_FADE_SEC)
      music = undefined
    }
  }

  const update = (moment: Moment) => {
    lastMoment = moment

    if (!settings.isOn) {
      return
    }

    if (!library) {
      if (!isLoading && !hasFailed) {
        void open()
      }

      heardStep = moment.step

      return
    }

    const nowMs = performance.now()
    const elapsedMs = nowMs - heardAtMs

    heardAtMs = nowMs
    prepareAhead(library, moment)

    const isAtEnd = moment.step >= moment.endStep

    if (!moment.isPlaying && !isAtEnd) {
      // the sounds stand still with the match, and go on with it
      if (context?.state === 'running') {
        void context.suspend()
      }

      if (heardStep !== undefined && heardStep !== moment.step) {
        stopAll(0)
        heardStep = moment.step
      }

      return
    }

    if (context?.state === 'suspended') {
      void context.resume()
    }

    if (moment.speed > FASTEST_HEARD) {
      stopAll(STOP_FADE_SEC)
      music?.stop(STOP_FADE_SEC)
      music = undefined
    } else {
      playReached(library, moment, elapsedMs)

      if (!isAtEnd) {
        updateMusic(library)
      }
    }

    library.mixer.update(elapsedMs / 1000)
    heardStep = moment.step
  }

  const set = (next: SoundSettings) => {
    if (next.isOn && !settings.isOn) {
      hasFailed = false
    }

    settings = next

    if (library && context) {
      library.output.gain.setTargetAtTime(loudnessOf(next.volume), context.currentTime, 0.02)
    }

    if (next.isOn) {
      void openContext().resume()
    } else {
      stopAll(JUMP_FADE_SEC)
      music?.stop(JUMP_FADE_SEC)
      music = undefined
      heardStep = undefined
    }
  }

  const close = () => {
    timesClosed += 1
    hasFailed = false
    stopAll(0)
    music = undefined
    library = undefined
    void context?.close()
    context = undefined
  }

  return { update, set, close }
}
