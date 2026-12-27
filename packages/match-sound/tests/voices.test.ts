import { describe, expect, test } from 'bun:test'
import type { FilePlay } from '../src/library'
import { filesOf, soundEventId } from '../src/library'
import { createChooser } from '../src/voices'

const file = (name: string, more: Partial<FilePlay> = {}): FilePlay => ({ file: name, bus: 1, volumeDb: 0, ...more })

// gives the values in turn, over and over
function drawing(...values: number[]): () => number {
  let at = 0

  return () => values[at++ % values.length] ?? 0
}

const oneSecond = () => 1

describe('soundEventId', () => {
  test('is the number the game knows an event by, whatever its case', () => {
    expect(soundEventId('Weapon_Impact_Strength')).toBe(2_956_371_318)
    expect(soundEventId('weapon_impact_strength')).toBe(2_956_371_318)
  })
})

describe('filesOf', () => {
  test('lists the files of every choice, stack, list and of the music', () => {
    const music = { parts: [{ file: 'intro', volumeDb: 0, entryMs: 0, exitMs: 1, loops: 1 }], bus: 1 }

    const play = {
      together: [
        { pick: [file('a'), file('b')], avoidRepeat: 1 },
        { turn: [file('c')] },
        { series: [file('d')], isRandom: false, loops: 1 },
      ],
    }

    expect(filesOf({ plays: [{ play }], music })).toEqual(['a', 'b', 'c', 'd', 'intro'])
  })
})

describe('createChooser', () => {
  test('settles the volume, the pitch and the delay of a file', () => {
    const { choose } = createChooser({ random: drawing(0.5), durationSecOf: oneSecond })

    const play = file('a', {
      volumeDb: -5,
      volumeRangeDb: [-2, 0],
      pitchCents: 1100,
      pitchRangeCents: [0, 200],
      delayMs: 30,
    })

    const [voice] = choose({ plays: [{ play, delayMs: 20, fadeInMs: 500 }] })

    expect(voice?.gain).toBeCloseTo(10 ** (-6 / 20))
    expect(voice?.rate).toBeCloseTo(2)
    expect(voice?.delaySec).toBeCloseTo(0.05)
    expect(voice?.fadeInSec).toBe(0.5)
  })

  test('plays a part of an event only as often as it says', () => {
    const { choose } = createChooser({ random: drawing(0.2, 0.4), durationSecOf: oneSecond })
    const event = { plays: [{ play: file('a'), chance: 0.3 }] }

    expect(choose(event)).toHaveLength(1)
    expect(choose(event)).toHaveLength(0)
  })

  test('waits a random time on top of the delay', () => {
    const { choose } = createChooser({ random: drawing(0.5), durationSecOf: oneSecond })

    const [voice] = choose({
      plays: [{ play: file('a', { delayRangeMs: [0, 200] }), delayMs: 50, delayRangeMs: [0, 100] }],
    })

    expect(voice?.delaySec).toBeCloseTo(0.2)
  })

  test('never picks one of the last few again', () => {
    const { choose } = createChooser({ random: drawing(0), durationSecOf: oneSecond })
    const event = { plays: [{ play: { pick: [file('a'), file('b'), file('c')], avoidRepeat: 2 } }] }
    const picked = Array.from({ length: 6 }, () => choose(event)[0]?.file)

    expect(picked).toEqual(['a', 'b', 'c', 'a', 'b', 'c'])
  })

  test('picks from a list no longer than what it avoids', () => {
    const { choose } = createChooser({ random: drawing(0), durationSecOf: oneSecond })
    const event = { plays: [{ play: { pick: [file('a'), file('b')], avoidRepeat: 5 } }] }

    expect(Array.from({ length: 3 }, () => choose(event)[0]?.file)).toEqual(['a', 'b', 'a'])
  })

  test('takes turns in order', () => {
    const { choose } = createChooser({ durationSecOf: oneSecond })
    const event = { plays: [{ play: { turn: [file('a'), file('b')] } }] }

    expect(Array.from({ length: 3 }, () => choose(event)[0]?.file)).toEqual(['a', 'b', 'a'])
  })

  test('plays the layers a hit is hard enough for, as loud as it is hard', () => {
    const { choose } = createChooser({ durationSecOf: oneSecond })

    const weak = file('weak', {
      byStrength: [
        [
          [0, 1],
          [40, 1],
          [40, 0],
        ],
      ],
    })

    const hard = file('hard', {
      byStrength: [
        [
          [40, 0],
          [40, 1],
          [100, 1],
        ],
        [
          [0, 0.5],
          [100, 1],
        ],
      ],
    })

    const event = { plays: [{ play: { together: [weak, hard] } }] }

    expect(choose(event, 20).map((voice) => voice.file)).toEqual(['weak'])
    expect(choose(event, 60).map(({ file: name, gain }) => [name, gain])).toEqual([['hard', 0.8]])
    // a sound the game gave no strength plays as its middle one
    expect(choose(event).map((voice) => voice.file)).toEqual(['hard'])
  })

  test('lays a list out one after another', () => {
    const { choose } = createChooser({ durationSecOf: oneSecond })
    const series = [file('a'), file('b', { pitchCents: 1200 })]

    const delays = (more: object) =>
      choose({ plays: [{ play: { series, isRandom: false, loops: 2, ...more } }] }).map((voice) => voice.delaySec)

    expect(delays({})).toEqual([0, 1, 1.5, 2.5])
    expect(delays({ everyMs: 100 }).map((sec) => Number(sec.toFixed(3)))).toEqual([0, 0.1, 0.2, 0.3])
    expect(delays({ gapMs: 500 })).toEqual([0, 1.5, 2.5, 4])
  })

  test('waits in a list for a file that repeats', () => {
    const { choose } = createChooser({ durationSecOf: oneSecond })
    const series = [file('a', { loops: 3 }), file('b', { loops: 2, loopMs: [250, 750] }), file('c')]
    const voices = choose({ plays: [{ play: { series, isRandom: false, loops: 1 } }] })

    expect(voices.map((voice) => voice.delaySec)).toEqual([0, 3, 4.5])
  })

  test('ends a list that repeats for ever, also one whose files take no time', () => {
    const play = { series: [file('a')], isRandom: false, loops: 0 }

    expect(createChooser({ durationSecOf: oneSecond }).choose({ plays: [{ play }] })).toHaveLength(60)
    expect(createChooser({ durationSecOf: () => 0 }).choose({ plays: [{ play }] })).toHaveLength(1)
  })
})
