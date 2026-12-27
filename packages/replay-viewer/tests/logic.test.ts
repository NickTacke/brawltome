import { describe, expect, test } from 'bun:test'
import { prepareMatch } from '@brawltome/match-drawing'
import { timelineWithSidekick, viewerTimeline } from '@brawltome/match-drawing/testing'
import type { ReplayHitboxRun, ReplayStage } from '@brawltome/replay-core'
import { timelineFromReplay } from '@brawltome/replay-core'
import { actionOfHeldKey, actionOfKey } from '../src/hooks/keyboard'
import { clampSpeed, nextSpeed, nextStep, nextStepWithin, speedOptions } from '../src/hooks/use-playback'
import { knockoutsOf, nextKnockoutStep, previousKnockoutStep } from '../src/knockouts'
import { lateErrors } from '../src/late-errors'
import { markerAt, markersIn, nextMarker, previousMarker } from '../src/markers'
import { availableOverlays } from '../src/ui/Controls'
import { formatClock, formatDuration } from '../src/ui/format'
import { THEME_DEFAULTS, VIEWER_CSS } from '../src/ui/styles'
import { trackKeyStep } from '../src/ui/Track'

const timeline = timelineFromReplay(viewerTimeline())

describe('nextStepWithin', () => {
  test('plays a part of the match over and over', () => {
    const part = { fromStep: 100, toStep: 200 }

    expect(nextStepWithin(timeline, 110, 32, part)).toBe(112)
    expect(nextStepWithin(timeline, 199, 32, part)).toBe(100)
    expect(nextStepWithin(timeline, 40, 32, part)).toBe(100)
    // a clip's start isn't always a whole step, and a page may pass it back rounded
    expect(nextStepWithin(timeline, 100, 32, { ...part, fromStep: 100.4 })).toBe(102)
  })
})

describe('nextStep', () => {
  test('moves by real time times the speed, a step every 16 ms', () => {
    expect(nextStep(timeline, 10, 32, 1, false)).toEqual({ step: 12, isAtEnd: false })
    expect(nextStep(timeline, 10, 32, 0.25, false)).toEqual({ step: 10.5, isAtEnd: false })
    expect(nextStep(timeline, 10, 32, 2, false)).toEqual({ step: 14, isAtEnd: false })
  })

  test('stops at the end, or starts again when looping', () => {
    expect(nextStep(timeline, 624, 32, 1, false)).toEqual({ step: 625, isAtEnd: true })
    expect(nextStep(timeline, 624, 32, 1, true)).toEqual({ step: 1, isAtEnd: false })
  })
})

describe('the overlays the viewer offers', () => {
  const match = prepareMatch(viewerTimeline())

  test('offers the overlays the timeline has data for', () => {
    expect(availableOverlays(match)).toEqual(['hud', 'names', 'inputs', 'trail', 'path', 'stun'])
  })

  test('offers the KO line for a match that says who knocked out whom', () => {
    const offersWith = (killer: number | null) => {
      const events = [{ step: 400, type: 'ko', player: 1, killer }]

      return availableOverlays(prepareMatch({ ...viewerTimeline(), events })).includes('knockouts')
    }

    expect(offersWith(2)).toBe(true)
    // they fell out alone
    expect(offersWith(1)).toBe(false)
    expect(offersWith(null)).toBe(false)
  })

  test("offers the screen shake for the api's shakes", () => {
    const withShakes = prepareMatch({ ...viewerTimeline(), shakes: [[300, 9]] })

    expect(availableOverlays(withShakes)).toContain('shake')
    expect(availableOverlays(prepareMatch({ ...viewerTimeline(), shakes: [] }))).not.toContain('shake')
  })

  test('offers the sidekicks only with art that can draw them', () => {
    const withSidekick = prepareMatch(timelineWithSidekick())
    const art = { drawPlayer: () => {} }
    const drawSidekick = () => {}

    expect(availableOverlays(withSidekick, { ...art, drawSidekick })).toContain('sidekicks')
    expect(availableOverlays(match, { ...art, drawSidekick })).not.toContain('sidekicks')
    expect(availableOverlays(withSidekick, art)).not.toContain('sidekicks')
    expect(availableOverlays(withSidekick, undefined)).not.toContain('sidekicks')
  })

  test("offers the hurtbox, launch and stun overlays for the api's hurtboxes and launches", () => {
    const hurtboxes = [{ slot: 1, from: 1, x: [0], y: [0], lineX: [0], lineY: [-400], radius: [250] }]
    const launch = { step: 300, attacker: 2, victim: 1, move: 'SwordNLight', strength: 20, angle: 45, stunMs: 336 }
    const launches = [{ ...launch, di: '', angleBeforeDi: null }]
    const source = viewerTimeline()
    const withoutHitstun = source.state.map((state) => ({ ...state, hitstun: [] }))
    const withBoth = prepareMatch({ ...source, state: withoutHitstun, hurtboxes, launches })

    expect(availableOverlays(withBoth)).toEqual([
      'hud',
      'names',
      'inputs',
      'trail',
      'path',
      'hurtboxes',
      'launches',
      'stun',
    ])
  })

  test("offers the hitbox overlay for the api's hitboxes", () => {
    const hitboxes: ReplayHitboxRun[] = [
      { player: 1, move: 'BaseNeutral', from: 10, steps: [[[0, 160, 60.5, 45, 33]], [], [[1, 170, 60, 40, 30]]] },
    ]

    const withHitboxes = prepareMatch({ ...viewerTimeline(), hitboxes })

    expect(availableOverlays(withHitboxes)).toContain('hitboxes')
  })

  test('offers the stage lines for a level that is recorded', () => {
    const stage: ReplayStage = {
      step: 0,
      collisionTypes: [[1, 'HardCollision']],
      collisions: [{ type: 1, line: [0, 400, 1000, 400] }],
      respawns: [],
      cameraBounds: [-1000, -800, 3000, 1600],
    }

    expect(availableOverlays(prepareMatch({ ...viewerTimeline(), stage }))).toContain('stage')
    expect(availableOverlays(match)).not.toContain('stage')
  })
})

test('the shortcuts', () => {
  expect(actionOfKey(' ', false)).toEqual({ type: 'toggle' })
  expect(actionOfKey('k', false)).toEqual({ type: 'toggle' })
  expect(actionOfKey('ArrowRight', false)).toEqual({ type: 'step', steps: 1 })
  expect(actionOfKey('ArrowLeft', true)).toEqual({ type: 'second', seconds: -1 })
  expect(actionOfKey('.', false)).toEqual({ type: 'step', steps: 1 })
  expect(actionOfKey('j', false)).toEqual({ type: 'second', seconds: -5 })
  expect(actionOfKey(']', false)).toEqual({ type: 'speed', direction: 1 })
  expect(actionOfKey('c', false)).toEqual({ type: 'camera' })
  expect(actionOfKey('f', false)).toEqual({ type: 'fullscreen' })
  expect(actionOfKey('n', false)).toEqual({ type: 'knockout', direction: 1 })
  expect(actionOfKey('P', false)).toEqual({ type: 'knockout', direction: -1 })
  expect(actionOfKey('x', false)).toBeUndefined()
})

test('formatClock gives minutes, seconds and hundredths', () => {
  expect(formatClock(0)).toBe('0:00.00')
  expect(formatClock(83_456)).toBe('1:23.45')
  expect(formatClock(-5)).toBe('0:00.00')
})

test('formatDuration gives minutes and seconds', () => {
  expect(formatDuration(153_216)).toBe('2:33')
  expect(formatDuration(9000)).toBe('0:09')
})

test('speeds stay between 0.25x and 4x, and step to the listed neighbours of any speed', () => {
  expect(clampSpeed(5)).toBe(4)
  expect(clampSpeed(0.1)).toBe(0.25)
  expect(clampSpeed(Number.NaN)).toBe(1)
  expect(nextSpeed(0.75, 1)).toBe(1)
  expect(nextSpeed(0.75, -1)).toBe(0.5)
  expect(nextSpeed(1, 1)).toBe(1.5)
  expect(nextSpeed(2, 1)).toBe(4)
  expect(nextSpeed(4, 1)).toBe(4)
  expect(nextSpeed(0.25, -1)).toBe(0.25)
  expect(speedOptions(0.75)).toEqual([0.25, 0.5, 0.75, 1, 1.5, 2, 4])
  expect(speedOptions(1)).toEqual([0.25, 0.5, 1, 1.5, 2, 4])
})

test('the theme properties are read with their defaults, never declared, so a parent can set them', () => {
  const declared = [...VIEWER_CSS.matchAll(/--btv-([a-z-]+)\s*:/g)].map(([, name]) => name)

  expect(declared.filter((name = '') => name in THEME_DEFAULTS)).toEqual([])
  expect(VIEWER_CSS).toContain(`background: var(--btv-background, ${THEME_DEFAULTS.background})`)
})

test('on a narrow stage the upper edge of every button in the bar is left to the seek line', () => {
  const clipped = [...VIEWER_CSS.matchAll(/\.btv-controls:has\(\.btv-seek-page\) ([^{]+?) \{ clip-path: inset\(/g)]
    .map(([, selector]) => selector)
    .join(' ')

  for (const button of [
    '.btv-play',
    '.btv-menu > .btv-button',
    '.btv-bar-end > .btv-button',
    '.btv-skips > .btv-button',
  ]) {
    expect(clipped).toContain(button)
  }

  // the groups let a press through to the line, and the buttons in them still take theirs
  expect(VIEWER_CSS).toContain('is(.btv-skips, .btv-bar-end, .btv-menu) { pointer-events: none; }')
  expect(VIEWER_CSS).toContain('is(.btv-skips, .btv-bar-end, .btv-menu) > :not(.btv-menu) { pointer-events: auto; }')
})

describe('late errors', () => {
  test('reach the onError the page passes at the time, and none after it stops listening', () => {
    const errors = lateErrors()
    const first: Error[] = []
    const second: Error[] = []

    errors.listen((error) => first.push(error))

    const stop = errors.listen((error) => second.push(error))

    errors.report(new Error('art failed'))
    stop()

    expect(first).toEqual([])
    expect(second.map((error) => error.message)).toEqual(['art failed'])
  })
})

describe('knockouts', () => {
  const timeline = timelineFromReplay(viewerTimeline())

  test('lists each KO of a player in play, and not the pass through ko while the game spawns everyone', () => {
    const spawning = viewerTimeline()
    const first = spawning.state[0]

    if (first) {
      first.status = [
        [0, 'spawning'],
        [16, 'ko'],
        [30, 'live'],
        [400, 'ko'],
        [450, 'respawning'],
        [460, 'live'],
      ]
    }

    expect(knockoutsOf(timelineFromReplay(spawning), [1, 2])).toEqual([{ step: 400, slot: 1 }])
  })

  test('next and previous land two seconds before a KO', () => {
    const knockouts = knockoutsOf(timeline, [1, 2])
    const leadIn = 2000 / 16

    expect(nextKnockoutStep(timeline, knockouts, 0)).toBe(400 - leadIn)
    expect(nextKnockoutStep(timeline, knockouts, 400 - leadIn)).toBeUndefined()
    expect(previousKnockoutStep(timeline, knockouts, 500)).toBe(400 - leadIn)
    expect(previousKnockoutStep(timeline, knockouts, 400 - leadIn)).toBeUndefined()
  })

  test('counts a last stock, which goes straight to eliminated', () => {
    const lastStock = viewerTimeline()
    const first = lastStock.state[0]

    if (first) {
      first.status = [
        [0, 'live'],
        [400, 'ko'],
        [450, 'respawning'],
        [460, 'live'],
        [900, 'eliminated'],
      ]
    }

    const steps = knockoutsOf(timelineFromReplay(lastStock), [1, 2]).map((knockout) => knockout.step)

    expect(steps).toEqual([400, 900])
  })

  test('previous keeps going back while the match plays on from a KO', () => {
    const leadIn = 2000 / 16

    const knockouts = [
      { step: 300, slot: 1 },
      { step: 600, slot: 2 },
    ]

    const watching = 600 - leadIn + 10

    expect(previousKnockoutStep(timeline, knockouts, watching)).toBe(300 - leadIn)
  })

  test('previous from just after landing on one of two close KOs goes to the earlier one', () => {
    const leadIn = 2000 / 16

    const knockouts = [
      { step: 1000, slot: 1 },
      { step: 1040, slot: 2 },
    ]

    expect(previousKnockoutStep(timeline, knockouts, 1040 - leadIn)).toBe(1000 - leadIn)
    expect(previousKnockoutStep(timeline, knockouts, 1040 - leadIn + 200)).toBe(1040 - leadIn)
  })

  test('next skips a KO whose lead-in is already playing', () => {
    const knockouts = [
      { step: timeline.startStep + 50, slot: 1 },
      { step: timeline.startStep + 600, slot: 2 },
    ]

    expect(nextKnockoutStep(timeline, knockouts, timeline.startStep)).toBe(timeline.startStep + 600 - 2000 / 16)
  })
})

describe('keys', () => {
  test('a held key repeats a seek but never flips a toggle back', () => {
    const held = (key: string) => actionOfHeldKey(key, false, true)

    expect(held('l')).toEqual({ type: 'second', seconds: 5 })
    expect(held(' ')).toBeUndefined()
    expect(held('f')).toBeUndefined()
  })

  test('the track moves a second on an arrow and ten on a page key', () => {
    const timeline = timelineFromReplay(viewerTimeline())

    expect(trackKeyStep(timeline, 'ArrowRight', 100)).toBe(100 + 1000 / 16)
    expect(trackKeyStep(timeline, 'PageDown', 700)).toBe(700 - 10_000 / 16)
    expect(trackKeyStep(timeline, 'Home', 300)).toBe(timeline.startStep)
    expect(trackKeyStep(timeline, 'x', 300)).toBeUndefined()
  })
})

describe('markers', () => {
  const markers = markersIn({ startStep: 0, endStep: 625 }, [
    { id: 'b', step: 300 },
    { id: 'a', step: 100 },
    { id: 'c', step: 500 },
    { id: 'late', step: 700 },
    { id: 'early', step: -5 },
    { id: 'broken', step: Number.NaN },
  ])

  test('keep the ones inside the match, in match order', () => {
    expect(markers.map((marker) => marker.id)).toEqual(['a', 'b', 'c'])
  })

  test('next is the first after the shown step', () => {
    expect(nextMarker(markers, 0)?.id).toBe('a')
    expect(nextMarker(markers, 100)?.id).toBe('b')
    expect(nextMarker(markers, 500)).toBeUndefined()
  })

  test('previous is the one being watched, or the one before it just after landing', () => {
    expect(previousMarker(markers, 300, 62.5)?.id).toBe('a')
    expect(previousMarker(markers, 340, 62.5)?.id).toBe('a')
    expect(previousMarker(markers, 400, 62.5)?.id).toBe('b')
    expect(previousMarker(markers, 100, 62.5)).toBeUndefined()
    expect(previousMarker(markers, 50, 62.5)).toBeUndefined()
  })

  test('of two markers on one step, next, previous and a press all take the first', () => {
    const twins = markersIn({ startStep: 0, endStep: 625 }, [
      { id: 'z', step: 100 },
      { id: 'first', step: 300 },
      { id: 'second', step: 300 },
    ])

    expect(nextMarker(twins, 150)?.id).toBe('first')
    expect(previousMarker(twins, 400, 62.5)?.id).toBe('first')
    expect(previousMarker(twins, 300, 62.5)?.id).toBe('z')
    expect(markerAt(twins, 30, (marker) => marker.step / 10)?.id).toBe('first')
  })

  test('of two markers with one id, the first is kept', () => {
    const kept = markersIn({ startStep: 0, endStep: 625 }, [
      { id: 'same', step: 300 },
      { id: 'same', step: 100 },
    ])

    expect(kept).toEqual([{ id: 'same', step: 300 }])

    const outsideFirst = markersIn({ startStep: 0, endStep: 625 }, [
      { id: 'same', step: 9999 },
      { id: 'same', step: 100 },
    ])

    expect(outsideFirst).toEqual([{ id: 'same', step: 100 }])
  })

  test('a press picks the nearest marker within six pixels, the earlier of two as near', () => {
    const pxOf = (marker: { step: number }) => marker.step / 10

    expect(markerAt(markers, 34, pxOf)?.id).toBe('b')
    expect(markerAt(markers, 37, pxOf)).toBeUndefined()
    expect(markerAt([...markers, { id: 'd', step: 340 }], 33, pxOf)?.id).toBe('d')
    expect(markerAt([...markers, { id: 'twin', step: 300 }], 30, pxOf)?.id).toBe('b')
  })
})
