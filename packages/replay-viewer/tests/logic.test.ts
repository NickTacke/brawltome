import { describe, expect, test } from 'bun:test'
import type { ReplayHitboxRun } from '@brawltome/replay-core'
import { cameraTrack, timelineFromReplay } from '@brawltome/replay-core'
import { actionOfKey } from '../src/hooks/keyboard'
import { clampSpeed, nextSpeed, nextStep, speedOptions } from '../src/hooks/use-playback'
import { cameraFor, prepareMatch, runsUntil, withPlayers } from '../src/match'
import { tinted } from '../src/plain-art/plain-art'
import { weaponOfObject } from '../src/plain-art/weapons'
import { slotColor } from '../src/slot-colors'
import { availableOverlays, formatClock } from '../src/ui/Controls'
import { moveLabel } from '../src/ui/InputDisplay'
import { THEME_DEFAULTS, VIEWER_CSS } from '../src/ui/styles'
import { viewerTimeline } from './fixture'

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
  expect(actionOfKey('x', false)).toBeUndefined()
})

test('formatClock gives minutes, seconds and hundredths', () => {
  expect(formatClock(0)).toBe('0:00.00')
  expect(formatClock(83_456)).toBe('1:23.45')
  expect(formatClock(-5)).toBe('0:00.00')
})

describe('prepareMatch', () => {
  const match = prepareMatch(viewerTimeline(), undefined)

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
    expect(match.has).toEqual({ inputs: true, hitboxes: false, hurtboxes: false, launches: false, stun: true })
    expect(availableOverlays(match)).toEqual(['hud', 'inputs', 'trail', 'path', 'stun'])

    const withBoxes = prepareMatch(
      { ...viewerTimeline(), hurtboxes: [{ step: 1, slot: 1, shapes: [{ shape: 'circle', x: 0, y: 0, radius: 5 }] }] },
      undefined,
    )

    expect(availableOverlays(withBoxes)).toContain('hurtboxes')
  })

  test("offers no hitbox overlay for the api's hitboxes, which it doesn't draw yet", () => {
    const hitboxes: ReplayHitboxRun[] = [{ player: 1, move: 'BaseNeutral', from: 1, steps: [[[0, 160, 60.5, 45, 33]]] }]
    const withHitboxes = prepareMatch({ ...viewerTimeline(), hitboxes }, undefined)

    expect(availableOverlays(withHitboxes)).not.toContain('hitboxes')
  })

  test("takes the stage prop's camera bounds until the timeline has its own", () => {
    const cameraBounds = { x: -1000, y: -800, width: 3000, height: 1600 }

    expect(prepareMatch(viewerTimeline(), { cameraBounds }).bounds).toBe(cameraBounds)
  })
})

test('slotColor cycles through the palette', () => {
  expect(slotColor(1)).not.toBe(slotColor(2))
  expect(slotColor(9)).toBe(slotColor(1))
})

test("tinted applies the game's multiplier and offset to a colour", () => {
  expect(tinted('#808080', undefined)).toBe('#808080')
  expect(tinted('#808080', { multiply: [1, 1, 1], add: [0x33, 0x33, 0x33] })).toBe('rgb(179, 179, 179)')
  expect(tinted('#ffffff', { multiply: [0.5, 0.5, 0.5], add: [200, 0, 0] })).toBe('rgb(255, 128, 128)')
})

test('weapons lying around are read from their object class', () => {
  expect(weaponOfObject('a__AnimationWeaponHammer')).toBe('Hammer')
  expect(weaponOfObject('a__AnimationWeaponCrate')).toBe('Crate')
  expect(weaponOfObject('a_DashDust01')).toBeUndefined()
})

test('moveLabel splits game names into words', () => {
  expect(moveLabel('NeutralLight')).toBe('Neutral Light')
  expect(moveLabel('')).toBe('')
})

test('speeds stay between 0.25x and 2x, and step to the listed neighbours of any speed', () => {
  expect(clampSpeed(5)).toBe(2)
  expect(clampSpeed(0.1)).toBe(0.25)
  expect(clampSpeed(Number.NaN)).toBe(1)
  expect(nextSpeed(0.75, 1)).toBe(1)
  expect(nextSpeed(0.75, -1)).toBe(0.5)
  expect(nextSpeed(1, 1)).toBe(1.5)
  expect(nextSpeed(2, 1)).toBe(2)
  expect(nextSpeed(0.25, -1)).toBe(0.25)
  expect(speedOptions(0.75)).toEqual([0.25, 0.5, 0.75, 1, 1.5, 2])
  expect(speedOptions(1)).toEqual([0.25, 0.5, 1, 1.5, 2])
})

test('the follow camera keeps the tracks of the four speeds used last', () => {
  const match = prepareMatch(viewerTimeline(), undefined)
  const atHalf = cameraFor(match, 0.5)
  const atOne = cameraFor(match, 1)

  for (const speed of [0.75, 1.25, 1.5]) {
    cameraFor(match, speed)
  }

  expect(cameraFor(match, 1)).toBe(atOne)
  expect(cameraFor(match, 0.5)).not.toBe(atHalf)
})

test('runsUntil keeps the part of a path up to a step', () => {
  const run = [0, 10, 20, 30].map((step) => ({ x: step, y: 0, step }))

  expect(runsUntil([run, [{ x: 40, y: 0, step: 40 }]], 20)).toEqual([run.slice(0, 3)])
  expect(runsUntil([run], 5)).toEqual([])
})

test('the follow camera plays at the playback speed, built once per speed', () => {
  const match = prepareMatch(viewerTimeline(), undefined)
  const atDouble = cameraFor(match, 2)

  expect(cameraFor(match, 2)).toBe(atDouble)
  expect(cameraFor(match, 1)).not.toBe(atDouble)

  const expected = cameraTrack(match.timeline, match.bounds, { fps: 60, speed: 2 })

  for (const step of [0, 100, 300, 500]) {
    expect(atDouble.at(step)).toEqual(expected.at(step))
  }
})

test('the theme properties are read with their defaults, never declared, so a parent can set them', () => {
  expect(VIEWER_CSS).not.toMatch(/--btv-[a-z-]+\s*:/)
  expect(VIEWER_CSS).not.toMatch(/var\(--btv-[a-z-]+\)/)
  expect(VIEWER_CSS).toContain(`background: var(--btv-background, ${THEME_DEFAULTS.background})`)
})
