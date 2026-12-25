import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { overlaysWith, prepareMatch, withPlayers } from '@brawltome/match-drawing'
import { fakeContext, rectsOf, saveDepthOf, textsOf, viewerTimeline } from '@brawltome/match-drawing/testing'
import { knockoutsOf } from '../src/knockouts'
import { drawHud } from '../src/video/draw-hud'
import { drawInputs } from '../src/video/draw-inputs'
import type { FightMoment } from '../src/video/moments'
import { fightMomentsOf } from '../src/video/moments'
import type { Mp4Frame } from '../src/video/mp4'
import { writeMp4 } from '../src/video/mp4'
import {
  bitsPerSecFor,
  clampedTo,
  clipAt,
  megabytesOf,
  mostBytesFor,
  movedTo,
  videoMsOf,
  wholeMatchOf,
  windowOf,
} from '../src/video/stretch'
import { videoNameOf } from '../src/video/use-saved-video'

const { timeline } = prepareMatch(viewerTimeline())
// 625 steps of 16 ms
const lastStep = timeline.endStep

type Box = { name: string; start: number; content: DataView }

const containers = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl'])

// every box of the file, those inside others after the one that holds them
function boxesIn(view: DataView, from = 0, to = view.byteLength): Box[] {
  const boxes: Box[] = []

  for (let at = from; at < to; at += view.getUint32(at)) {
    const size = view.getUint32(at)
    const name = String.fromCharCode(...[4, 5, 6, 7].map((offset) => view.getUint8(at + offset)))

    boxes.push({ name, start: at, content: new DataView(view.buffer, at + 8, size - 8) })

    if (containers.has(name)) {
      boxes.push(...boxesIn(view, at + 8, at + size))
    }
  }

  return boxes
}

const frameOf = (index: number, bytes: number[], isKey = false): Mp4Frame => ({
  data: new Uint8Array(bytes),
  timeUs: Math.round((index * 1e6) / 60),
  isKey,
})

async function fileOf(frames: Mp4Frame[]) {
  const file = writeMp4({ width: 1280, height: 720, fps: 60, settings: new Uint8Array([1, 2, 3]), frames })
  const view = new DataView(await file.arrayBuffer())
  const boxes = boxesIn(view)

  const box = (name: string) => {
    const found = boxes.find((candidate) => candidate.name === name)

    if (!found) {
      throw new Error(`no ${name} box`)
    }

    return found
  }

  return { view, boxes, box, type: file.type }
}

const numbersIn = ({ content }: Box) =>
  Array.from({ length: content.byteLength / 4 }, (_, index) => content.getUint32(index * 4))

describe('writeMp4', () => {
  const frames = [frameOf(0, [10, 11, 12], true), frameOf(1, [20]), frameOf(2, [30, 31], true)]

  test('puts the index before the frames, so a video plays while it still downloads', async () => {
    const { boxes, type } = await fileOf(frames)
    const outer = boxes.filter(({ name }) => ['ftyp', 'moov', 'mdat'].includes(name))

    expect(outer.map(({ name }) => name)).toEqual(['ftyp', 'moov', 'mdat'])
    expect(type).toBe('video/mp4')
  })

  test('points at where the frames are, with the size of each and which can be jumped to', async () => {
    const { view, box } = await fileOf(frames)
    const [, , firstByte = 0] = numbersIn(box('stco'))

    expect([...new Uint8Array(view.buffer, firstByte)]).toEqual([10, 11, 12, 20, 30, 31])
    expect(numbersIn(box('stsz'))).toEqual([0, 0, 3, 3, 1, 2])
    expect(numbersIn(box('stss'))).toEqual([0, 2, 1, 3])
  })

  test('lasts as long as its frames', async () => {
    const { box } = await fileOf(Array.from({ length: 90 }, (_, index) => frameOf(index, [index], index === 0)))
    const [, , , timescale, duration] = numbersIn(box('mvhd'))

    expect([timescale, duration]).toEqual([1000, 1500])
  })

  test('says when a frame is shown only for an encoder that hands them out in another order', async () => {
    const inOrder = await fileOf(frames)
    const reordered = await fileOf([frameOf(0, [1], true), frameOf(2, [2]), frameOf(1, [3])])

    expect(inOrder.boxes.some(({ name }) => name === 'ctts')).toBe(false)
    expect(numbersIn(reordered.box('ctts')).map((value) => value | 0)).toEqual([0x1000000, 3, 1, 0, 1, 512, 1, -512])
  })
})

function momentAt(firstStep: number, endStep: number, isKnockout: boolean): FightMoment {
  return { firstStep, endStep, shownStep: endStep, slots: [1, 2], isKnockout }
}

describe('the moments a clip can start from', () => {
  const hit = (step: number, attacker: number, target: number) => ({ type: 'hit' as const, step, attacker, target })

  test('are strings of hits on one player, however the other hits back meanwhile', () => {
    const events = [hit(100, 1, 2), hit(120, 2, 1), hit(150, 1, 2), hit(400, 1, 2)]
    const match = prepareMatch({ ...viewerTimeline(), events })

    expect(fightMomentsOf(match, []).map(({ firstStep, endStep, slots }) => [firstStep, endStep, slots])).toEqual([
      [100, 150, [1, 2]],
      [120, 120, [2, 1]],
      [400, 400, [1, 2]],
    ])
  })

  test('are KOs with the string that led to them, and falls with what came before', () => {
    const events = [hit(100, 2, 1), hit(130, 2, 1)]
    const match = prepareMatch({ ...viewerTimeline(), events })

    const knockouts = [
      { step: 200, slot: 1 },
      { step: 600, slot: 1 },
    ]

    expect(fightMomentsOf(match, knockouts).filter(({ isKnockout }) => isKnockout)).toEqual([
      { firstStep: 100, endStep: 200, shownStep: 130, slots: [2, 1], isKnockout: true },
      { firstStep: 506.25, endStep: 600, shownStep: 506.25, slots: [1], isKnockout: true },
    ])
  })
})

describe('the stretch of a video', () => {
  test('is the ten seconds up to the step shown, moved up at the start of a match', () => {
    const long = { ...timeline, endStep: 5000 }

    expect(clipAt(long, 3000)).toEqual({ stretch: { fromStep: 2375, toStep: 3000 }, about: null })
    expect(clipAt(long, 100).stretch).toEqual({ fromStep: 0, toStep: 625 })
    expect(clipAt({ ...timeline, endStep: 300 }, 100).stretch).toEqual({ fromStep: 0, toStep: 300 })
  })

  test('is the KO being watched or just seen, from three seconds before its first hit to two after it', () => {
    const long = { ...timeline, endStep: 5000 }
    const knockout = momentAt(2000, 2100, true)
    const moments = [momentAt(1000, 1100, true), knockout]
    const around = { stretch: { fromStep: 1813, toStep: 2225 }, about: knockout }

    // three seconds are 187.5 steps
    expect(clipAt(long, 2050, moments)).toEqual(around)
    expect(clipAt(long, 2800, moments)).toEqual(around)
    expect(clipAt(long, 2900, moments).about).toBeNull()
    // at the start of a match it is the first one
    expect(clipAt(long, 0, moments).about).toBe(moments[0] ?? null)
  })

  test('holds a KO that follows right after, and is no longer than thirty seconds', () => {
    const long = { ...timeline, endStep: 9000 }
    const first = momentAt(4000, 4100, true)

    expect(clipAt(long, 4100, [first, momentAt(4150, 4220, true)]).stretch.toStep).toBe(4345)
    expect(clipAt(long, 4100, [first, momentAt(4150, 4230, true)]).stretch.toStep).toBe(4225)
    expect(clipAt(long, 5000, [momentAt(2000, 5000, true)]).stretch).toEqual({ fromStep: 3250, toStep: 5125 })
  })

  test('lets a string that is landing come to its end', () => {
    const long = { ...timeline, endStep: 5000 }
    const string = momentAt(2000, 2100, false)

    // a second is 62.5 steps
    expect(clipAt(long, 2050, [string])).toEqual({ stretch: { fromStep: 1538, toStep: 2163 }, about: string })
    expect(clipAt(long, 2200, [string]).about).toBeNull()
  })

  test('is shown on the line with as much on either side, which only moves on when it has to', () => {
    const long = { ...timeline, endStep: 9000 }
    const window = windowOf(long, { fromStep: 4000, toStep: 4600 })

    expect(window).toEqual({ fromStep: 3400, toStep: 5200 })
    expect(windowOf(long, { fromStep: 3700, toStep: 4300 }, window)).toBe(window)
    expect(windowOf(long, { fromStep: 3450, toStep: 4050 }, window)).toEqual({ fromStep: 2850, toStep: 4650 })
    // the shortest line stays put for a clip however short
    const shortest = windowOf(long, { fromStep: 4000, toStep: 4070 })

    expect(windowOf(long, { fromStep: 4000, toStep: 4080 }, shortest)).toBe(shortest)
    // twenty seconds for a short one, and no further than the match goes
    expect(windowOf(long, { fromStep: 0, toStep: 100 })).toEqual({ fromStep: 0, toStep: 1250 })
    expect(windowOf(timeline, { fromStep: 100, toStep: 200 })).toEqual({ fromStep: 0, toStep: 625 })
  })

  test('keeps its length when it is moved', () => {
    const clip = { fromStep: 100, toStep: 300 }

    expect(movedTo(timeline, clip, 250)).toEqual({ fromStep: 250, toStep: 450 })
    expect(movedTo(timeline, clip, 600)).toEqual({ fromStep: 425, toStep: 625 })
    expect(movedTo(timeline, clip, -50)).toEqual({ fromStep: 0, toStep: 200 })
  })

  test('stops at the other end a second before it, and at the ends of the match', () => {
    const clip = { fromStep: 200, toStep: 400 }

    expect(clampedTo(timeline, { ...clip, fromStep: 390 }, clip).fromStep).toBe(338)
    expect(clampedTo(timeline, { ...clip, toStep: 100 }, clip).toStep).toBe(263)
    expect(clampedTo(timeline, { ...clip, fromStep: -50 }, clip)).toEqual({ fromStep: 0, toStep: 400 })
    expect(clampedTo(timeline, { ...clip, toStep: 9000 }, clip)).toEqual({ fromStep: 200, toStep: lastStep })
    expect(clampedTo(timeline, { fromStep: 500, toStep: 9000 }, clip)).toEqual({ fromStep: 500, toStep: lastStep })
  })

  test('stays two seconds on the last KO', () => {
    expect(videoMsOf(timeline, { fromStep: 0, toStep: 125 })).toBe(2000)
    expect(videoMsOf(timeline, wholeMatchOf(timeline))).toBe(12_000)
  })

  test('fits in what Discord takes without Nitro for as long as the picture stays good', () => {
    expect([10_000, 36_000, 45_000, 57_600].map(megabytesOf)).toEqual([5, 18, 18, 18])
    expect([10_000, 57_600, 57_700].map(mostBytesFor)).toEqual([20_000_000, 20_000_000, 100_000_000])
    expect(bitsPerSecFor(57_600, mostBytesFor(57_600))).toBe(2_500_000)
  })

  test('gets the best picture again once it is too long for that, up to what Discord plays', () => {
    expect(bitsPerSecFor(60_000, mostBytesFor(60_000))).toBe(4_000_000)
    expect(megabytesOf(60_000)).toBe(30)
    expect(megabytesOf(600_000)).toBeCloseTo(90)
  })
})

describe('the name of a video', () => {
  const named = (teams: Array<number | undefined>) =>
    withPlayers(
      prepareMatch(viewerTimeline()),
      teams.map((team, index) => ({ slot: index + 1, name: `Player ${index + 1}`, team })),
    )

  test('is who played whom', () => {
    expect(videoNameOf(named([undefined, undefined]))).toBe('Player 1 vs Player 2.mp4')
  })

  test('keeps teammates together', () => {
    const names = new Map([1, 2, 3, 4].map((slot) => [slot, `P${slot}`]))

    const teams = [
      [1, 3],
      [2, 4],
    ]

    expect(videoNameOf({ teams, teamOrder: [1, 3, 2, 4], names })).toBe('P1 & P3 vs P2 & P4.mp4')
  })

  test('leaves out what a file name may not have', () => {
    const names = new Map([[1, 'a/b: "c"']])

    expect(videoNameOf({ teams: [[1]], teamOrder: [1], names })).toBe('ab c.mp4')
  })
})

describe('what a video shows over the match', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'Path2D')

  beforeAll(() => {
    Object.assign(globalThis, { Path2D: class {} })
  })

  afterAll(() => {
    if (before) {
      Object.defineProperty(globalThis, 'Path2D', before)
    } else {
      Reflect.deleteProperty(globalThis, 'Path2D')
    }
  })

  // player 1 is knocked out by player 2 at 400
  const events = [{ step: 400, type: 'ko', player: 1, killer: 2 }] as const

  const match = withPlayers(prepareMatch({ ...viewerTimeline(), events: [...events] }), [
    { slot: 1, name: 'Alpha' },
    { slot: 2, name: 'Bravo' },
  ])

  const contextOf = () => fakeContext(Object.assign({} as HTMLCanvasElement, { width: 1280, height: 720 }))

  const hudAt = (step: number, overlays: { hud: boolean; knockouts: boolean }) => {
    const ctx = contextOf()
    const knockouts = knockoutsOf(match.timeline, match.slots)

    drawHud(ctx, { match, step, overlays: overlaysWith(overlays), knockouts, pictures: new Map(), fontFamily: 'x' })
    expect(saveDepthOf(ctx)).toBe(0)

    return textsOf(ctx).map(({ text }) => text)
  }

  test("is everyone's name, stocks and damage in the corner", () => {
    expect(hudAt(310, { hud: true, knockouts: true })).toEqual(['ALP', '3', '37', 'BRA', '2', '0'])
  })

  test('is who knocked out whom after a KO, only with that overlay on', () => {
    expect(hudAt(440, { hud: false, knockouts: true })).toEqual(['BRA', 'KO', 'ALP'])
    expect(hudAt(440, { hud: false, knockouts: false })).toEqual([])
  })

  test('is a panel for each player with the inputs on', () => {
    const ctx = contextOf()

    drawInputs(ctx, { match, step: 310, fontFamily: 'x' })

    expect(textsOf(ctx).map(({ text }) => text)).toEqual(expect.arrayContaining(['Alpha', 'Bravo']))
    expect(rectsOf(ctx).filter(({ color }) => color === 'rgba(15, 16, 18, 0.78)')).toHaveLength(2)
    expect(saveDepthOf(ctx)).toBe(0)
  })
})
