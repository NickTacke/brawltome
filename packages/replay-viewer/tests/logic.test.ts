import { describe, expect, test } from 'bun:test'
import type { Matrix, ReplayHitboxRun, ReplayStage } from '@brawltome/replay-core'
import { cameraTrack, timelineFromReplay } from '@brawltome/replay-core'
import { namePointOf, nameScaleOf, stackNames } from '../src/draw/draw-names'
import { hitboxPartsAt } from '../src/hitbox-runs'
import { actionOfHeldKey, actionOfKey } from '../src/hooks/keyboard'
import { clampSpeed, nextSpeed, nextStep, speedOptions } from '../src/hooks/use-playback'
import { knockoutsOf, nextKnockoutStep, previousKnockoutStep } from '../src/knockouts'
import { lateErrors } from '../src/late-errors'
import { markerAt, markersIn, nextMarker, previousMarker } from '../src/markers'
import { cameraFor, prepareMatch, runsUntil, wholeStageView, withPlayers } from '../src/match'
import { moveNotation } from '../src/move-notation'
import { isPlainColor, matchColors, playerColors, slotColor } from '../src/slot-colors'
import { availableOverlays } from '../src/ui/Controls'
import { formatClock, formatDuration } from '../src/ui/format'
import { THEME_DEFAULTS, VIEWER_CSS } from '../src/ui/styles'
import { trackKeyStep } from '../src/ui/Track'
import { timelineWithSidekick, viewerTimeline } from './fixture'

const timeline = timelineFromReplay(viewerTimeline())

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

describe('prepareMatch', () => {
  const match = prepareMatch(viewerTimeline())

  test('names and colours each slot, from the players prop first', () => {
    expect([...match.names]).toEqual([
      [1, 'P1'],
      [2, 'P2'],
    ])

    const named = withPlayers(match, [{ slot: 2, name: 'Bödvar main', color: '#ffffff' }])

    expect(named.names.get(2)).toBe('Bödvar main')
    expect(named.colors.get(2)).toBe('#ffffff')
    expect(named.colors.get(1)).toBe(slotColor(1))
  })

  test('offers the overlays the timeline has data for', () => {
    expect(match.has).toEqual({
      knockouts: false,
      shakes: false,
      sidekicks: false,
      inputs: true,
      hitboxes: false,
      stage: false,
      hurtboxes: false,
      launches: false,
      stun: true,
    })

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

    expect(withBoth.has).toMatchObject({ hurtboxes: true, launches: true, stun: false })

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

  test("offers the hitbox overlay for the api's hitboxes, and finds each part out at a step", () => {
    const hitboxes: ReplayHitboxRun[] = [
      { player: 1, move: 'BaseNeutral', from: 10, steps: [[[0, 160, 60.5, 45, 33]], [], [[1, 170, 60, 40, 30]]] },
    ]

    const withHitboxes = prepareMatch({ ...viewerTimeline(), hitboxes })

    expect(availableOverlays(withHitboxes)).toContain('hitboxes')
    expect(hitboxPartsAt(hitboxes, 10.6)).toEqual([{ slot: 1, x: 160, y: 60.5, radiusX: 45, radiusY: 33 }])
    expect(hitboxPartsAt(hitboxes, 11)).toEqual([])
    expect(hitboxPartsAt(hitboxes, 12)).toEqual([{ slot: 1, x: 170, y: 60, radiusX: 40, radiusY: 30 }])
    expect(hitboxPartsAt(hitboxes, 13)).toEqual([])
    expect(hitboxPartsAt(hitboxes, 9)).toEqual([])
  })

  test("takes the timeline's own camera bounds, and the box around its collision lines as the camera's floor", () => {
    const stage: ReplayStage = {
      step: 0,
      collisionTypes: [[1, 'HardCollision']],
      collisions: [{ type: 1, line: [0, 400, 1000, 400] }],
      respawns: [],
      cameraBounds: [-1000, -800, 3000, 1600],
    }

    const withStage = prepareMatch({ ...viewerTimeline(), stage })

    expect(withStage.bounds).toEqual({ x: -1000, y: -800, width: 3000, height: 1600 })
    expect(withStage.floor).toEqual({ x: 0, y: 400, width: 1000, height: 0 })
    expect(availableOverlays(withStage)).toContain('stage')
    expect(availableOverlays(prepareMatch(viewerTimeline()))).not.toContain('stage')
  })

  test('the whole stage camera widens to the blast zones while they are drawn', () => {
    const blastZones = {
      left: -2000,
      top: -1500,
      right: 3000,
      bottom: 1500,
      extra: 100,
      hardLeft: false,
      hardRight: false,
      softTop: false,
    }

    const stage: ReplayStage = {
      step: 0,
      collisionTypes: [[1, 'HardCollision']],
      collisions: [{ type: 1, line: [0, 400, 1000, 400] }],
      respawns: [],
      cameraBounds: [-1000, -800, 3000, 1600],
      blastZones,
    }

    const withStage = prepareMatch({ ...viewerTimeline(), stage })

    expect(wholeStageView(withStage, false)).toEqual(withStage.bounds)
    expect(wholeStageView(withStage, true)).toEqual({ x: -2140, y: -1640, width: 5280, height: 3280 })
  })
})

test('slotColor cycles through the palette', () => {
  expect(slotColor(1)).not.toBe(slotColor(2))
  expect(slotColor(9)).toBe(slotColor(1))
})

test('a team match colours each side warm or cool, and anything else by slot', () => {
  const doubles = [
    { slot: 1, side: 1 },
    { slot: 2, side: 2 },
    { slot: 3, side: 1 },
    { slot: 4, side: 2 },
  ]

  expect([...playerColors(doubles, true)]).toEqual([
    [1, '#e5484d'],
    [3, '#e2a336'],
    [2, '#3e8ed0'],
    [4, '#30a46c'],
  ])

  const duel = [
    { slot: 1, side: 1 },
    { slot: 2, side: 2 },
  ]

  expect(playerColors(duel, false).get(2)).toBe(slotColor(2))
})

test('formatDuration gives minutes and seconds', () => {
  expect(formatDuration(153_216)).toBe('2:33')
  expect(formatDuration(9000)).toBe('0:09')
})

test('moves read as players write them', () => {
  expect(moveNotation('SwordAirSideCombo')).toBe('sair')
  expect(moveNotation('SpearSmashDownComboActualGladiator')).toBe('dsig')
  expect(moveNotation('BaseNeutral')).toBe('nlight')
  expect(moveNotation('KatarAirUpHeavy')).toBe('rec')
  expect(moveNotation('ChargeThrow')).toBe('throw')
  expect(moveNotation('GreatswordSN2Ender')).toBe('nender')
  expect(moveNotation('GreatswordDStance')).toBe('')
  expect(moveNotation('')).toBe('')
  expect(moveNotation('AxeSmashUp')).toBe('nsig')
  expect(moveNotation('HammerGroundPound')).toBe('gp')
  expect(moveNotation('BowAirDown')).toBe('dair')
  expect(moveNotation('BaseSide')).toBe('slight')
  expect(moveNotation('BaseDown')).toBe('dlight')
  expect(moveNotation('SwordThrownHit')).toBe('throw')
  expect(moveNotation('BaseLight')).toBe('clash')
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

test('the game camera fits its view to the frame shape', () => {
  const match = prepareMatch(viewerTimeline())
  const wide = cameraFor(match, 1, 21 / 9).at(300)
  const square = cameraFor(match, 1, 1).at(300)

  expect((wide?.width ?? 0) / (wide?.height ?? 1)).toBeCloseTo(21 / 9, 1)
  expect((square?.width ?? 0) / (square?.height ?? 1)).toBeCloseTo(1, 1)
})

test('the game camera keeps the tracks of the four speeds used last', () => {
  const match = prepareMatch(viewerTimeline())
  const atHalf = cameraFor(match, 0.5, 16 / 9)
  const atOne = cameraFor(match, 1, 16 / 9)

  for (const speed of [0.75, 1.25, 1.5]) {
    cameraFor(match, speed, 16 / 9)
  }

  expect(cameraFor(match, 1, 16 / 9)).toBe(atOne)
  expect(cameraFor(match, 0.5, 16 / 9)).not.toBe(atHalf)
})

test('runsUntil keeps the part of a path up to a step', () => {
  const run = [0, 10, 20, 30].map((step) => ({ x: step, y: 0, step }))

  expect(runsUntil([run, [{ x: 40, y: 0, step: 40 }]], 20)).toEqual([run.slice(0, 3)])
  expect(runsUntil([run], 5)).toEqual([])
})

test('the game camera plays at the playback speed, built once per speed', () => {
  const match = prepareMatch(viewerTimeline())
  const atDouble = cameraFor(match, 2, 16 / 9)

  expect(cameraFor(match, 2, 16 / 9)).toBe(atDouble)
  expect(cameraFor(match, 1, 16 / 9)).not.toBe(atDouble)

  const expected = cameraTrack(match.timeline, match.bounds, {
    fps: 60,
    speed: 2,
    screen: { width: 1920, height: 1080 },
  })

  for (const step of [0, 100, 300, 500]) {
    expect(atDouble.at(step)).toEqual(expected.at(step))
  }
})

test('the theme properties are read with their defaults, never declared, so a parent can set them', () => {
  const declared = [...VIEWER_CSS.matchAll(/--btv-([a-z-]+)\s*:/g)].map(([, name]) => name)
  // the stage's shape, the room under it, a player's colour and how tall a menu may be are the viewer's own
  const isOwn = /^(aspect|reserved|player|switches|menu-(room|rows|whole|cut|height))$/
  const withoutDefault = [...VIEWER_CSS.matchAll(/var\(--btv-([a-z-]+)\)/g)].map(([, name]) => name)

  expect(declared.filter((name = '') => name in THEME_DEFAULTS)).toEqual([])
  expect(withoutDefault.filter((name = '') => !isOwn.test(name))).toEqual([])
  expect(VIEWER_CSS).toContain(`background: var(--btv-background, ${THEME_DEFAULTS.background})`)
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

describe('the names over players', () => {
  const pose = { animationIndex: 0, frame: 0, facingRight: true, x: 100, y: 1000, weapon: 'Unarmed' }
  const place = { levelToCanvas: [0.5, 0, 0, 0.5, 10, 20] as Matrix, scale: 0.5 }

  const bubbleAt = (y: number) => ({
    slot: '1',
    x: 100,
    y,
    radius: 50,
    angle: 0,
    alpha: 1,
    player: { x: 100, y },
    zoom: 1,
  })

  test('grow and shrink with the camera, down to letters of 11 px', () => {
    const scaleAt = (scale: number, pixelRatio: number) => nameScaleOf([scale, 0, 0, scale, 0, 0], pixelRatio)

    expect(scaleAt(1.2, 2)).toBe(1.2)
    expect(scaleAt(0.4, 1)).toBe(0.4)
    expect(scaleAt(0.1, 1)).toBeCloseTo(11 / 47)
    expect(scaleAt(0.1, 2)).toBeCloseTo(22 / 47)
  })

  test("sit over the head as high as the game's", () => {
    expect(namePointOf(pose, undefined, place)).toEqual({ x: 60, y: (1000 - 216) / 2 + 20 })
  })

  test('go over a bubble, and under one at the top edge', () => {
    const height = 38 / 2

    const over = { x: 60, y: (600 - 50 - 10) / 2 + 20, isUnderBubble: false }
    const under = { x: 60, y: (20 + 50 + 10) / 2 + 20 + height, isUnderBubble: true }

    expect(namePointOf(pose, bubbleAt(600), place)).toEqual(over)
    expect(namePointOf(pose, bubbleAt(20), place)).toEqual(under)
  })

  test('leave the picture with a player at the top edge', () => {
    expect(namePointOf({ ...pose, y: 150 }, undefined, place)).toEqual({ x: 60, y: (150 - 216) / 2 + 20 })
  })
})

test('names of players standing together stack, the lower one staying put', () => {
  const together = [
    { x: 100, y: 300, width: 80 },
    { x: 130, y: 310, width: 80 },
    { x: 400, y: 300, width: 80 },
  ]

  expect(stackNames(together, 40, 2).map((box) => box.y)).toEqual([310 - 40 - 2, 310, 300])
})

test('names leave the top of the picture together, neither pushed back onto the players', () => {
  const leaving = [
    { x: 100, y: -4, width: 80 },
    { x: 120, y: -10, width: 80 },
  ]

  expect(stackNames(leaving, 40, 2).map((box) => box.y)).toEqual([-4, -4 - 40 - 2])
})

test('a name passes every name in its way', () => {
  const pile = [
    { x: 100, y: 280, width: 80 },
    { x: 110, y: 300, width: 80 },
    { x: 120, y: 290, width: 80 },
  ]

  expect(stackNames(pile, 40, 2).map((box) => box.y)).toEqual([300 - 2 * 42, 300, 300 - 42])
})

test('a name under a bubble goes up past the name of a player in the level, not down onto their head', () => {
  const names = [
    { x: 100, y: 90, width: 80, isUnderBubble: true },
    { x: 120, y: 100, width: 80 },
  ]

  expect(stackNames(names, 40, 2).map((box) => box.y)).toEqual([100 - 42, 100])

  // also when the first in its way is under a bubble
  const pile = [
    { x: 100, y: 90, width: 80, isUnderBubble: true },
    { x: 110, y: 88, width: 80, isUnderBubble: true },
    { x: 120, y: 130, width: 80 },
  ]

  expect(stackNames(pile, 40, 2).map((box) => box.y)).toEqual([90, 90 - 42, 130])
})

test('names under bubbles at the top edge stack downwards, off the bubbles', () => {
  const underBubbles = [
    { x: 100, y: 90, width: 80, isUnderBubble: true },
    { x: 120, y: 90, width: 80, isUnderBubble: true },
  ]

  expect(stackNames(underBubbles, 40, 2).map((box) => box.y)).toEqual([90, 90 + 40 + 2])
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

test("the page's colours go over the viewer's for the slots it names", () => {
  const players = [
    { slot: 1, side: 0 },
    { slot: 2, side: 1 },
  ]

  const colors = matchColors(players, false, { 2: '#d95926', 3: '#000000' })

  expect([...colors]).toEqual([
    [1, slotColor(1)],
    [2, '#d95926'],
  ])
})

test('a page colour the canvas cannot draw leaves the viewer colour', () => {
  const players = [
    { slot: 1, side: 0 },
    { slot: 2, side: 1 },
    { slot: 3, side: 2 },
    { slot: 4, side: 3 },
  ]

  const colors = matchColors(players, false, { 1: '', 2: 'var(--blue)', 3: 'currentColor', 4: 'inherit' })

  expect([...colors.values()]).toEqual([slotColor(1), slotColor(2), slotColor(3), slotColor(4)])

  for (const value of [
    'env(safe-area-inset-top)',
    'attr(data-c type(<color>))',
    '-webkit-link',
    'light-dark(red, blue)',
  ]) {
    expect(isPlainColor(value)).toBe(false)
  }
})

test('in the browser a page colour must parse as a colour', () => {
  const before = globalThis.CSS

  globalThis.CSS = { supports: (_property: string, value: string) => value !== 'blu' } as typeof CSS

  try {
    expect(isPlainColor('#3987e5')).toBe(true)
    expect(isPlainColor('blu')).toBe(false)
  } finally {
    globalThis.CSS = before
  }
})

test('page colours go over the side colours of a team match', () => {
  const doubles = [
    { slot: 1, side: 1 },
    { slot: 2, side: 2 },
    { slot: 3, side: 1 },
    { slot: 4, side: 2 },
  ]

  const colors = matchColors(doubles, true, { 3: '#3987e5' })

  expect(colors.get(1)).toBe('#e5484d')
  expect(colors.get(3)).toBe('#3987e5')
  expect(colors.get(4)).toBe('#30a46c')
})
