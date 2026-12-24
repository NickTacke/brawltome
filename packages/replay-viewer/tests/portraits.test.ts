import { describe, expect, test } from 'bun:test'
import type { PlayerInfo } from '@brawltome/replay-drawing'
import { DEFAULT_OVERLAYS, prepareMatch, withPlayers } from '@brawltome/replay-drawing'
import { viewerTimeline } from '@brawltome/replay-drawing/testing'
import { headUrlsOf, picturesOf } from '../src/portraits'

const place = { x: 0.2, y: -0.3, width: 0.6, height: 1.1 }
const koPlace = { ...place, x: 0.1 }
const head = { url: 'head.webp', ...place, ko: { url: 'ko.webp', ...koPlace } }

const matchOf = (player: Omit<PlayerInfo, 'slot'>) =>
  withPlayers(prepareMatch(viewerTimeline()), [{ slot: 1, ...player }, { slot: 2 }])

describe('picturesOf', () => {
  test("shows the page's own portrait first, then the match's head, then the tile's picture", () => {
    const match = matchOf({ portraitUrl: 'page.webp', head, tilePictureUrl: 'tile.webp' })

    expect(picturesOf(match, 1, 'idle')).toEqual([
      { url: 'page.webp' },
      { url: 'head.webp', place },
      { url: 'tile.webp' },
    ])
  })

  test('has nothing for a player without a picture, who is their colour', () => {
    expect(picturesOf(matchOf({ head }), 2, 'idle')).toEqual([])
  })

  test('shows a match drawn before it had heads with what the page has', () => {
    expect(picturesOf(matchOf({ tilePictureUrl: 'tile.webp' }), 1, 'ko')).toEqual([{ url: 'tile.webp' }])
  })

  test('shows the face asked for, and the usual one when that fails', () => {
    expect(picturesOf(matchOf({ head }), 1, 'ko')).toEqual([
      { url: 'ko.webp', place: koPlace },
      { url: 'head.webp', place },
    ])
  })

  test('shows the usual face for one the head does not have', () => {
    expect(picturesOf(matchOf({ head }), 1, 'victory')).toEqual([{ url: 'head.webp', place }])
  })
})

describe('headUrlsOf', () => {
  const whole = { ...head, victory: { url: 'victory.webp', ...place } }

  const urlsWith = (
    overlays: { hud: boolean; knockouts: boolean },
    player: Omit<PlayerInfo, 'slot'> = { head: whole },
  ) => headUrlsOf(matchOf(player), { ...DEFAULT_OVERLAYS, ...overlays })

  test('is the faces the corner and the KO line can show', () => {
    expect(urlsWith({ hud: true, knockouts: false })).toEqual(['head.webp', 'ko.webp'])
    expect(urlsWith({ hud: false, knockouts: true })).toEqual(['ko.webp', 'victory.webp'])
    expect(urlsWith({ hud: true, knockouts: true })).toEqual(['head.webp', 'ko.webp', 'victory.webp'])
    expect(urlsWith({ hud: false, knockouts: false })).toEqual([])
  })

  test('has the usual face for one the head does not have', () => {
    expect(urlsWith({ hud: false, knockouts: true }, { head })).toEqual(['ko.webp', 'head.webp'])
  })

  test("leaves out a head the page's own portrait hides", () => {
    expect(urlsWith({ hud: true, knockouts: true }, { head: whole, portraitUrl: 'page.webp' })).toEqual([])
  })
})
