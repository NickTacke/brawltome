import type { Cue, MatchSounds } from './cues'
import { cuesOf } from './cues'
import type { Files } from './files'
import { createFiles } from './files'
import type { EventStop, SoundEvent, SoundIndex } from './library'
import { filesOf, isSoundIndex, soundEventId } from './library'
import { createMeter } from './meter'
import type { Mixer, PlayingVoice } from './mixer'
import { createMixer } from './mixer'
import type { Music } from './music'
import { createMusic } from './music'
import type { Voice } from './voices'
import { createChooser } from './voices'

export type SoundSettings = {
  isOn: boolean
  // 0 to 1
  volume: number
  hasMusic: boolean
  // 0 to 1, of the volume
  musicVolume: number
}

// how loud it sounds, 0 to 1 of the loudest
export type SoundLevels = { sound: number; music: number }

// the match as the page shows it at a frame
export type Moment = { step: number; endStep: number; stepMs: number; isPlaying: boolean; speed: number }

export type MatchSound = {
  // plays what the match reached since the last frame. once a frame, also while it stands still
  update: (moment: Moment) => void
  set: (settings: SoundSettings) => void
  levels: () => SoundLevels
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
// without a frame for this long the match stands still, as in a hidden tab
const REST_AFTER_MS = 500
// the last knock-out and what it echoes are over by then
const REST_AFTER_END_MS = 8000
// what a browser takes as the visitor's word that audio may start
const PRESSES = ['click', 'keydown'] as const
// people hear loudness by its power, so half the slider is a quarter of the height
const loudnessOf = (volume: number) => volume ** 2
// 6 dB down, as the hits stand far out of the game's mix. every volume is quieter by it, the full one too
const MIX_HEIGHT = 0.5

// closing the audio fails what it was still asked for, which nobody needs to hear of
const ignoreClosed = () => undefined

type Sounding = { event: number; stopStep: number | undefined; voices: Map<PlayingVoice, string> }

type Library = { index: SoundIndex; files: Files; mixer: Mixer; output: GainNode; music: MusicVolume; meters: Meters }

// its level is read before its volume, as the sound's is
type MusicVolume = { input: GainNode; output: GainNode }

type Meters = { sound: () => number; music: () => number }

async function readIndex(url: string, signal: AbortSignal): Promise<SoundIndex> {
  const response = await fetch(url, { signal })

  if (!response.ok) {
    throw new Error(`load the sound library ${url}: status ${response.status}`)
  }

  const index: unknown = await response.json()

  if (!isSoundIndex(index)) {
    throw new Error(`the sound library ${url} is of another version`)
  }

  return index
}

// createMatchSound plays a match's sounds along with its replay. nothing is loaded and no audio is opened before the
// match plays with its sound on
export function createMatchSound(options: MatchSoundOptions): MatchSound {
  const cues = cuesOf(options.sounds)
  const eventIds = new Map(options.sounds.names.map((name) => [name, soundEventId(name)]))
  let settings = options.settings
  let context: AudioContext | undefined
  let library: Library | undefined
  let isLoading = false
  // a library that didn't load is asked for again once the sound is turned on again, not each frame
  let hasFailed = false
  // a new one each time it closes, which drops what was asked for before that
  let downloads = new AbortController()
  let music: Music | undefined
  let heardStep: number | undefined
  let heardAtMs = 0
  // the match played to its end, which sounds on after its last step
  let isPlayingOut = false
  let lastMoment: Moment | undefined
  let sounding: Sounding[] = []
  // the audio was asked to run and doesn't yet
  let isWaking = false
  let restTimer: ReturnType<typeof setTimeout> | undefined

  const chooser = createChooser({ durationSecOf: (file) => library?.files.ready(file)?.duration ?? 0 })
  const eventOf = (name: string): SoundEvent | undefined => library?.index.events[eventIds.get(name) ?? 0]

  const musicPlay = () => options.sounds.names.map((name) => eventOf(name)?.music).find((play) => play !== undefined)

  const prepareAhead = (current: Library, { step, stepMs, speed }: Moment) => {
    const aheadSteps = (DECODE_AHEAD_MS * Math.max(speed, 1)) / stepMs
    const events = cues.between(step - 1, step + aheadSteps).map((cue) => eventOf(cue.name))
    const known = events.filter((event) => event !== undefined).filter((event) => !event.music)

    current.files.prepare('sounds', known.flatMap(filesOf))
  }

  const rest = () => {
    clearTimeout(restTimer)
    isWaking = false
    isPlayingOut = false
    context?.suspend().catch(ignoreClosed)
  }

  const restIn = (delayMs: number) => {
    clearTimeout(restTimer)
    restTimer = setTimeout(rest, delayMs)
  }

  // a browser keeps audio still until the visitor presses something. a match that plays before that gets its sound with
  // the first press
  const onPress = () => {
    if (isWaking) {
      context?.resume().catch(ignoreClosed)
    }
  }

  const openContext = (): AudioContext => {
    if (!context) {
      context = new AudioContext({ latencyHint: 'interactive' })

      for (const press of PRESSES) {
        window.addEventListener(press, onPress, true)
      }
    }

    return context
  }

  const wake = () => {
    if (!isWaking) {
      isWaking = true
      openContext().resume().catch(ignoreClosed)
    }
  }

  const fetchAll = ({ files }: Library) => {
    const events = options.sounds.names.map(eventOf).filter((event) => event !== undefined)

    files.fetch(events.filter((event) => !event.music).flatMap(filesOf))
  }

  const open = async () => {
    const { signal } = downloads

    isLoading = true
    // before the index is there, as some browsers only let audio start in the press that starts the match
    wake()
    // a match that waits for its art has no frames until then
    restIn(REST_AFTER_MS)

    try {
      const index = await readIndex(`${options.libraryUrl}/index.json`, signal)

      if (signal.aborted) {
        return
      }

      const opened = openContext()
      const output = new GainNode(opened, { gain: MIX_HEIGHT * loudnessOf(settings.volume) })
      const urlOf = (file: string) => `${options.libraryUrl}/files/${file}`

      const mixed = new GainNode(opened)
      const musicInput = new GainNode(opened)
      const musicOutput = new GainNode(opened, { gain: loudnessOf(settings.musicVolume) })

      mixed.connect(output).connect(opened.destination)
      musicInput.connect(musicOutput)

      library = {
        index,
        output,
        files: createFiles({ context: opened, urlOf, signal, onError: options.onError }),
        mixer: createMixer(opened, index.buses, mixed),
        music: { input: musicInput, output: musicOutput },
        meters: { sound: createMeter(opened, mixed), music: createMeter(opened, musicInput) },
      }

      // muted since it was asked for
      if (!settings.isOn) {
        return
      }

      fetchAll(library)

      if (lastMoment) {
        prepareAhead(library, lastMoment)
      }
    } catch (error) {
      if (signal.aborted) {
        return
      }

      hasFailed = true
      options.onError(error instanceof Error ? error : new Error(String(error)))
    } finally {
      // a later one may be loading by now
      if (!signal.aborted) {
        isLoading = false
      }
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

  const stopMusic = (fadeSec: number) => {
    music?.stop(fadeSec)
    music = undefined
  }

  const updateMusic = (current: Library) => {
    if (!settings.hasMusic) {
      stopMusic(STOP_FADE_SEC)

      return
    }

    const play = musicPlay()

    if (!music && play && context) {
      current.music.output.connect(current.mixer.inputOf(play.bus))
      music = createMusic({ context, files: current.files, play, into: current.music.input })
    }

    music?.update()
  }

  const isJump = ({ step, stepMs, speed }: Moment, elapsedMs: number) => {
    const movedMs = (step - (heardStep ?? step - 1)) * stepMs

    return movedMs < 0 || movedMs > Math.max(elapsedMs, LONGEST_FRAME_MS / 4) * speed + LONGEST_FRAME_MS
  }

  // the sounds between the last frame and this one
  const playReached = (current: Library, { step }: Moment) => {
    stopDue(step)

    for (const cue of cues.between(heardStep ?? step - 1, step)) {
      startCue(cue, current, 0)
    }
  }

  // the sounds after the match's last step, which no frame reaches
  const playOut = (current: Library, { step, stepMs }: Moment) => {
    isPlayingOut = true

    for (const cue of cues.between(step, step + AFTER_END_MS / stepMs)) {
      startCue(cue, current, (cue.step - step) * stepMs)
    }

    stopMusic(END_FADE_SEC)
  }

  // the sounds stand still with the match and go on with it, unless it is moved meanwhile
  const standStill = (step: number) => {
    rest()

    if (heardStep !== undefined && heardStep !== step) {
      stopAll(0)
      heardStep = step
    }
  }

  const update = (moment: Moment) => {
    const wasPlaying = lastMoment?.isPlaying ?? false

    lastMoment = moment

    if (!settings.isOn) {
      return
    }

    if (!library) {
      if (moment.isPlaying && !isLoading && !hasFailed) {
        void open()
      } else if (!moment.isPlaying) {
        rest()
      }

      if (moment.isPlaying && isLoading) {
        restIn(REST_AFTER_MS)
      }

      heardStep = moment.step

      return
    }

    const nowMs = performance.now()
    const elapsedMs = nowMs - heardAtMs
    const isAtEnd = moment.step >= moment.endStep
    const hasJumped = isJump(moment, elapsedMs)

    heardAtMs = nowMs
    prepareAhead(library, moment)

    if (!isAtEnd || hasJumped) {
      isPlayingOut = false
    }

    const hasPlayedOn = wasPlaying && !hasJumped && heardStep !== undefined && moment.step > heardStep
    const hasArrived = isAtEnd && hasPlayedOn

    // the frame that reaches the end also stops the match
    if (!moment.isPlaying && !hasArrived && !isPlayingOut) {
      // so does the one that reaches where the page has it stop, whose sounds go on when the match does
      if (hasPlayedOn && context?.state === 'running' && moment.speed <= FASTEST_HEARD) {
        playReached(library, moment)
        heardStep = moment.step
      }

      standStill(moment.step)

      return
    }

    restIn(isAtEnd ? REST_AFTER_END_MS : REST_AFTER_MS)

    // what starts on audio that stands still would all sound at once when it runs
    if (context?.state !== 'running') {
      wake()

      return
    }

    isWaking = false

    if (moment.speed > FASTEST_HEARD) {
      stopAll(STOP_FADE_SEC)
      stopMusic(STOP_FADE_SEC)
    } else if (hasJumped) {
      stopAll(JUMP_FADE_SEC)
    } else {
      playReached(library, moment)

      if (hasArrived) {
        playOut(library, moment)
      }
    }

    if (!isAtEnd && moment.speed <= FASTEST_HEARD) {
      updateMusic(library)
    }

    library.mixer.update(elapsedMs / 1000)
    heardStep = moment.step
  }

  const set = (next: SoundSettings) => {
    const isTurnedOn = next.isOn && !settings.isOn

    settings = next

    if (isTurnedOn) {
      hasFailed = false
      library?.files.retry()
    }

    if (isTurnedOn && library) {
      fetchAll(library)
    }

    if (library && context) {
      library.output.gain.setTargetAtTime(MIX_HEIGHT * loudnessOf(next.volume), context.currentTime, 0.02)
      library.music.output.gain.setTargetAtTime(loudnessOf(next.musicVolume), context.currentTime, 0.02)
    }

    if (!next.isOn) {
      stopAll(JUMP_FADE_SEC)
      stopMusic(JUMP_FADE_SEC)
      heardStep = undefined
      restIn(REST_AFTER_MS)
    }
  }

  const close = () => {
    downloads.abort()
    downloads = new AbortController()
    isLoading = false
    hasFailed = false
    stopAll(0)
    music = undefined
    library = undefined
    clearTimeout(restTimer)
    isWaking = false
    void context?.close()
    context = undefined

    for (const press of PRESSES) {
      window.removeEventListener(press, onPress, true)
    }
  }

  const levels = (): SoundLevels =>
    library && context?.state === 'running'
      ? { sound: library.meters.sound(), music: library.meters.music() }
      : { sound: 0, music: 0 }

  return { update, set, levels, close }
}
