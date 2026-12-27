import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import type { SoundIndex } from '../src/library'
import { soundEventId } from '../src/library'
import type { MatchSound, Moment, SoundSettings } from '../src/match-sound'
import { createMatchSound } from '../src/match-sound'
import type { FakeAudio } from './fake-audio'
import { installFakeAudio } from './fake-audio'

const file = (name: string) => ({ play: { file: name, bus: 1, volumeDb: 0 } })

const library: SoundIndex = {
  version: 1,
  events: {
    [soundEventId('Music')]: {
      music: {
        parts: [
          { file: 'intro', volumeDb: 0, entryMs: 0, exitMs: 2000, loops: 1 },
          { file: 'loop', volumeDb: -20, entryMs: 500, exitMs: 10_500, loops: 0 },
        ],
        bus: 2,
      },
    },
    [soundEventId('Jump')]: { plays: [file('jump')] },
    [soundEventId('Shield')]: { plays: [file('shield')] },
    [soundEventId('Pound')]: { plays: [{ play: { file: 'pound', bus: 1, volumeDb: 0, loops: 3 } }] },
    [soundEventId('Swing')]: { plays: [file('swing'), file('voice')] },
    [soundEventId('Swing_Hit')]: { stops: [{ event: soundEventId('Swing'), files: ['swing'] }] },
    [soundEventId('Shield_Off')]: { stops: [{ event: soundEventId('Shield'), fadeMs: 500 }] },
    [soundEventId('Knockout')]: { plays: [file('knockout')] },
  },
  buses: { 1: { volumeDb: 0 }, 2: { volumeDb: 0 } },
}

const sounds = {
  names: ['Music', 'Jump', 'Shield', 'Shield_Off', 'Knockout', 'Swing', 'Swing_Hit', 'Pound'],
  played: [
    [0, 0],
    [100, 1],
    [110, 2, null, 130],
    [200, 2],
    [220, 3],
    [300, 5],
    [310, 6],
    [400, 7],
    [1010, 4],
  ] as Array<[number, number, (number | null)?, (number | null)?]>,
}

const on: SoundSettings = { isOn: true, volume: 1, hasMusic: false, musicVolume: 1 }

let audio: FakeAudio
let errors: Error[]
let sound: MatchSound

const settle = () => Bun.sleep(0)

const at = (step: number, more: Partial<Moment> = {}) =>
  sound.update({ step, endStep: 1000, stepMs: 16, isPlaying: true, speed: 1, ...more })

// plays from a step to another in frames of one step
const playThrough = (from: number, to: number, more: Partial<Moment> = {}) => {
  for (let step = from; step <= to; step++) {
    at(step, more)
  }
}

async function open(settings: SoundSettings, step: number): Promise<void> {
  sound = createMatchSound({ sounds, libraryUrl: '/sounds', settings, onError: (error) => errors.push(error) })
  sound.set(settings)
  at(step)
  await settle()
  at(step)
  await settle()
}

const heard = () => audio.started.map((started) => started.file)

beforeEach(() => {
  audio = installFakeAudio(library)
  errors = []
})

afterEach(() => {
  sound.close()
  audio.restore()
})

describe('createMatchSound', () => {
  test('opens and loads nothing while it is off', async () => {
    await open({ ...on, isOn: false }, 90)
    playThrough(90, 120)

    expect(audio.contexts).toHaveLength(0)
  })

  test('opens and loads nothing before the match plays', async () => {
    sound = createMatchSound({ sounds, libraryUrl: '/sounds', settings: on, onError: (error) => errors.push(error) })
    sound.set(on)
    at(90, { isPlaying: false })
    await settle()
    expect(audio.contexts).toHaveLength(0)

    at(90)
    // opened in the same turn as the press that plays the match, or some browsers keep it silent
    expect(audio.contexts).toHaveLength(1)
  })

  test('is heard from the first press on when the match plays by itself', async () => {
    audio.waitForPress()
    await open(on, 90)
    playThrough(91, 150)
    expect(heard()).toEqual([])

    audio.press()
    await settle()
    playThrough(151, 200)
    expect(heard()).toEqual(['shield'])
  })

  test('stays still when the match is paused before the audio runs', async () => {
    audio.waitForPress()
    await open(on, 90)
    at(90, { isPlaying: false })
    audio.press()
    await settle()
    expect(audio.contexts[0]?.state).toBe('suspended')
  })

  test('asks for a library that fails once, and again when the sound is turned on again', async () => {
    audio.restore()
    audio = installFakeAudio({ version: 0 })
    await open(on, 90)

    for (let step = 91; step < 95; step++) {
      at(step)
      await settle()
    }

    expect(errors).toHaveLength(1)

    sound.set({ ...on, isOn: false })
    sound.set(on)
    at(95)
    await settle()
    expect(errors).toHaveLength(2)
  })

  test('plays each sound once, when the match reaches its step', async () => {
    await open(on, 90)
    playThrough(91, 99)
    expect(heard()).toEqual([])

    playThrough(100, 105)
    expect(heard()).toEqual(['jump'])
  })

  test('plays at its own pitch at twice the speed, and nothing above that', async () => {
    await open(on, 90)
    playThrough(91, 105, { speed: 2 })
    expect(audio.started.map(({ file: name, rate }) => [name, rate])).toEqual([['jump', 1]])

    playThrough(106, 115, { speed: 4 })
    expect(heard()).toEqual(['jump'])
  })

  test('leaves out what a jump of the clock passes', async () => {
    await open(on, 90)
    at(195)
    expect(heard()).toEqual([])

    playThrough(196, 201)
    await settle()
    expect(errors).toEqual([])
  })

  test('stands still with the match and goes on with it', async () => {
    await open(on, 90)
    playThrough(91, 100)
    at(100, { isPlaying: false })
    await settle()
    expect(audio.contexts[0]?.state).toBe('suspended')
    expect(audio.started[0]?.stoppedAtSec).toBeUndefined()

    at(101)
    await settle()
    expect(audio.contexts[0]?.state).toBe('running')
    expect(heard()).toEqual(['jump'])
  })

  test('stays still when its volume changes while the match is paused', async () => {
    await open(on, 90)
    at(90, { isPlaying: false })
    await settle()

    sound.set({ ...on, volume: 0.5 })
    at(90, { isPlaying: false })
    await settle()
    expect(audio.contexts[0]?.state).toBe('suspended')
  })

  test('stays still when a paused match is moved to its end', async () => {
    await open({ ...on, hasMusic: true }, 90)
    at(90, { isPlaying: false })
    await settle()

    at(1000, { isPlaying: false })
    await settle()
    expect(audio.contexts[0]?.state).toBe('suspended')
    expect(heard()).not.toContain('knockout')
  })

  test('leaves out the last knock-out when the match is moved to its end while it plays', async () => {
    await open(on, 90)
    playThrough(91, 95)
    at(1000)
    // decoded by now, so only what is asked for keeps it from being heard
    await settle()
    at(1000)
    at(1000, { isPlaying: false })
    expect(heard()).toEqual([])
  })

  test('plays what sounds at the step the match is stopped at once it goes on', async () => {
    await open(on, 90)
    playThrough(91, 99)
    at(100, { isPlaying: false })
    await settle()

    expect(heard()).toEqual(['jump'])
    expect(audio.started[0]?.stoppedAtSec).toBeUndefined()
    expect(audio.contexts[0]?.state).toBe('suspended')
  })

  test('gets no files once it is muted while the library is on its way, and all of them when it is unmuted', async () => {
    sound = createMatchSound({ sounds, libraryUrl: '/sounds', settings: on, onError: (error) => errors.push(error) })
    at(90)
    sound.set({ ...on, isOn: false })
    await settle()
    expect(audio.asked).toEqual(['/sounds/index.json'])

    sound.set(on)
    expect(audio.asked).toContain('/sounds/files/knockout')
  })

  test('ends its downloads and fails nothing when it is closed', async () => {
    audio.waitForPress()
    sound = createMatchSound({ sounds, libraryUrl: '/sounds', settings: on, onError: (error) => errors.push(error) })
    at(90)
    sound.close()
    await settle()

    expect(audio.signals.every((signal) => signal?.aborted)).toBe(true)
    expect(audio.contexts[0]?.state).toBe('closed')
    expect(errors).toEqual([])
  })

  test('starts again after it was closed, with audio of its own', async () => {
    await open(on, 90)
    sound.close()
    at(95)
    await settle()
    at(96)
    await settle()
    playThrough(97, 100)

    expect(audio.contexts).toHaveLength(2)
    expect(audio.contexts[1]?.state).toBe('running')
    expect(heard()).toEqual(['jump'])
  })

  test('lets the audio rest a little after it is muted', async () => {
    await open(on, 90)
    sound.set({ ...on, isOn: false })
    await Bun.sleep(600)

    expect(audio.contexts[0]?.state).toBe('suspended')
  })

  test('stays still when its volume changes, before the next frame too', async () => {
    await open(on, 90)
    at(90, { isPlaying: false })
    await settle()

    sound.set({ ...on, volume: 0.5 })
    await settle()
    expect(audio.contexts[0]?.state).toBe('suspended')
  })

  test('asks again for a file that failed once the sound is turned on again', async () => {
    audio.failFiles(true)
    await open(on, 90)
    expect(errors).toHaveLength(1)

    audio.failFiles(false)
    sound.set({ ...on, isOn: false })
    sound.set(on)
    at(91)
    await settle()
    playThrough(92, 100)
    expect(heard()).toEqual(['jump'])
  })

  test('rests while a match that plays waits for its art, and is heard once that is there', async () => {
    sound = createMatchSound({ sounds, libraryUrl: '/sounds', settings: on, onError: (error) => errors.push(error) })
    at(90)
    await Bun.sleep(600)
    expect(audio.contexts[0]?.state).toBe('suspended')

    at(91)
    await settle()
    playThrough(92, 100)
    expect(heard()).toEqual(['jump'])
  })

  test('tells how loud the music is before its volume, and all of it as it is mixed', async () => {
    await open({ ...on, hasMusic: true, musicVolume: 0.5 }, 1)
    at(2)
    await settle()
    at(3)

    const quiet = sound.levels()

    expect(quiet.music).toBe(1)
    expect(quiet.sound).toBeGreaterThan(0)
    expect(quiet.sound).toBeLessThan(1)

    sound.set({ ...on, hasMusic: true, musicVolume: 1 })
    expect(sound.levels()).toEqual({ sound: 1, music: 1 })
  })

  test("leaves the game's mix quieter than it is, also at full volume", async () => {
    await open(on, 90)
    playThrough(91, 100)

    const [context] = audio.contexts

    expect(context?.destination.height()).toBe(0.5)

    sound.set({ ...on, volume: 0.5 })
    expect(context?.destination.height()).toBe(0.125)
  })

  test('opens at the volume it was given', async () => {
    await open({ ...on, volume: 0.5 }, 90)
    playThrough(91, 100)
    expect(audio.contexts[0]?.destination.height()).toBe(0.125)
  })

  test('tells of a sound without music', async () => {
    await open(on, 90)
    expect(sound.levels()).toEqual({ sound: 0, music: 0 })

    playThrough(91, 100)
    expect(sound.levels().sound).toBeGreaterThan(0)
    expect(sound.levels().music).toBe(0)
  })

  test('fades the music out at the end', async () => {
    await open({ ...on, hasMusic: true }, 990)
    at(991)
    await settle()
    playThrough(992, 1000)

    const music = audio.started.find(({ file: name }) => name === 'intro')

    expect(music?.stoppedAtSec).toBe(2)
  })

  test('stands still when no frame comes, as in a hidden tab', async () => {
    await open(on, 90)
    playThrough(91, 100)
    expect(audio.contexts[0]?.state).toBe('running')

    await Bun.sleep(600)
    expect(audio.contexts[0]?.state).toBe('suspended')

    at(101)
    await settle()
    expect(audio.contexts[0]?.state).toBe('running')
  })

  test('ends a sound at the step the game ended it', async () => {
    await open(on, 105)
    playThrough(106, 129)
    expect(audio.started[0]).toEqual({ file: 'shield', atSec: 0, rate: 1, gain: 1 })

    at(130)
    expect(audio.started[0]?.stoppedAtSec).toBe(0.25)
  })

  test('ends the sounds of an event another one stops', async () => {
    await open(on, 195)
    playThrough(196, 220)

    expect(audio.started).toEqual([{ file: 'shield', atSec: 0, rate: 1, gain: 1, stoppedAtSec: 0.5 }])
  })

  test('ends only the files a stop names', async () => {
    await open(on, 295)
    playThrough(296, 310)

    expect(audio.started.map(({ file: name, stoppedAtSec }) => [name, stoppedAtSec])).toEqual([
      ['swing', 0.01],
      ['voice', undefined],
    ])
  })

  test('repeats a sound as often as the game does', async () => {
    await open(on, 395)
    playThrough(396, 400)

    expect(audio.started.map(({ file: name, stoppedAtSec }) => [name, stoppedAtSec])).toEqual([['pound', 3]])
  })

  test('plays the last knock-out after the match has ended', async () => {
    await open(on, 990)
    playThrough(991, 1000)
    at(1000, { isPlaying: false })

    expect(audio.started).toEqual([{ file: 'knockout', atSec: 0.16, rate: 1, gain: 1 }])
    expect(audio.contexts[0]?.state).toBe('running')
  })

  test('plays the music in a row and repeats its last part', async () => {
    await open({ ...on, hasMusic: true }, 1)
    at(2)
    await settle()
    at(3)
    audio.pass(1.5)
    at(4)
    audio.pass(10)
    at(5)

    expect(audio.started.map(({ file: name, atSec, gain }) => [name, atSec, gain])).toEqual([
      ['intro', 0, 1],
      // its entry, half a second in, comes at the intro's exit
      ['loop', 1.5, 0.1],
      ['loop', 11.5, 0.1],
    ])
  })
})
