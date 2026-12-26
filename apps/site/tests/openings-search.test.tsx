import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { legendAvatarUrl } from '../src/components/guild/legend-avatar-url'
import { readMatchStory } from '../src/components/match/page/match-story'
import { matchOptionsOf } from '../src/components/match/page/search/match-options'
import { inReadingOrder, menuSectionsOf } from '../src/components/match/page/search/menu-sections'
import type { SearchOption } from '../src/components/match/page/search/search-option'
import {
  closestFirst,
  countOf,
  foundIn,
  hitTestOf,
  isShown,
  toggled,
} from '../src/components/match/page/search/search-option'
import { FoundMarks } from '../src/components/match/page/timeline/FoundMarks'
import { KoMarks } from '../src/components/match/page/timeline/KoMarks'
import { readInsights } from './match-fixtures'

const story = readMatchStory(readInsights('duel-a'))
const options = matchOptionsOf(story)
const { moments } = story

const menuOf = (picks: SearchOption[], typed = '') => menuSectionsOf(options, moments, picks, typed)
const [sword] = options.weapons

describe('what the openings can be searched for', () => {
  test('holds only what happened in the match, with how many openings each leaves', () => {
    const everything = [...options.result, ...options.began, ...options.kinds, ...options.anywhere]

    expect(everything.length).toBeGreaterThan(5)

    for (const option of everything) {
      expect(countOf(moments, [], option)).toBe(moments.filter(option.isMatch).length)
      expect(countOf(moments, [], option)).toBeGreaterThan(0)
    }
  })

  test('names who was hit only where that is not simply the other one', () => {
    const team = matchOptionsOf(readMatchStory(readInsights('doubles-a')))

    expect(options.on).toEqual([])
    expect(team.on).toHaveLength(4)
  })

  test('puts what has no picture under one name for gadgets, apart from the weapons', () => {
    const [first, ...others] = moments
    const mine = { ...first, hits: first.hits.map((hit) => ({ ...hit, weapon: 'StickyBomb' })) }
    const withMine = matchOptionsOf({ ...story, moments: [mine, ...others] })

    expect(withMine.weapons.map(({ weapon }) => weapon.key)).not.toContain('StickyBomb')
    expect(withMine.gadgets.map(({ label }) => label)).toEqual(['Gadgets', 'Sticky Bomb'])
    expect(options.gadgets).toEqual([])

    const thrown = menuSectionsOf(withMine, [mine, ...others], [], 'sticky').found

    expect(thrown.map(({ option }) => option.key)).toEqual(['StickyBomb'])
  })
})

describe('the menu', () => {
  test('shows the match at a glance, and the moves of a weapon in its place', () => {
    const atRest = menuOf([])

    expect(atRest.weapons).toHaveLength(options.weapons.length)
    expect(atRest.moves).toEqual([])
    // the panel has its own button for those
    expect(atRest.result.map(({ option }) => option.key)).not.toContain('ko')

    const withWeapon = menuOf([sword.weapon])

    expect(withWeapon.weapons).toHaveLength(options.weapons.length)
    expect(withWeapon.moves).toHaveLength(sword.moves.length)
    expect([...withWeapon.result, ...withWeapon.began]).toEqual([])
  })

  test('keeps the moves of a weapon in one order, whatever landed most', () => {
    const order = ['nLight', 'sLight', 'dLight', 'nSig', 'sSig', 'dSig', 'nAir', 'sAir', 'dAir', 'Rec', 'GP', 'Throw']

    for (const { moves } of options.weapons) {
      const labels = moves.map(({ label }) => label)

      expect(labels).toEqual(order.filter((label) => labels.includes(label)))
    }
  })

  test('finds a move by its short and its long name, any weapon first', () => {
    const [move] = options.anywhere.filter(({ label }) => label === 'nLight' || label === 'sLight')
    const long = move.label === 'nLight' ? 'neutral light' : 'side light'
    const byShort = inReadingOrder(menuOf([], move.label))

    expect(byShort[0]).toBe(move)
    expect(byShort.length).toBeGreaterThan(1)
    expect(inReadingOrder(menuOf([], long))).toEqual(byShort)
    expect(menuOf([], 'nothing like it').found).toEqual([])
  })

  test('takes what is named as typed before what is only known by it', () => {
    const [whiff] = options.began
    const gadgets = { ...whiff, key: 'gadgets', label: 'Gadgets', words: ['thrown'] }
    const move = { ...whiff, key: 'any throw', label: 'throw', words: [] }

    expect(closestFirst([gadgets, move], 'Thr')).toEqual([move, gadgets])
  })

  test('leaves out what would find nothing beside what is picked', () => {
    const [whiff] = options.began
    const left = menuOf([whiff]).weapons

    for (const { option, count } of left) {
      expect(count).toBe(moments.filter((moment) => isShown(moment, [whiff, option])).length)
      expect(count).toBeGreaterThan(0)
    }
  })
})

describe('what was found on the timeline', () => {
  test('begins at the hit that was searched for, and is nothing while everything is shown', () => {
    const [first] = moments.filter(({ hits }) => hits.length > 1)
    const [opener, second] = first.hits
    const later = { ...second, code: 'GP', offsetMs: 400 }
    const string = { ...first, hits: [opener, later] }
    const isHit = ({ code }: typeof later) => code === 'GP'
    const pick: SearchOption = { group: 'move', key: 'any gp', label: 'GP', words: [], isMatch: () => true, isHit }

    expect(foundIn([string], [pick])).toEqual([{ moment: string, foundMs: string.startMs + 400 }])
    expect(foundIn(moments, [])).toBeNull()
  })

  test('is marked from there to its end', () => {
    const moment = { ...moments[0], startMs: 1000, endMs: 5000 }
    const mark = renderToStaticMarkup(<FoundMarks moments={[{ moment, foundMs: 2000 }]} durationMs={10_000} />)

    expect(mark).toContain('left:20%;width:30%')
  })

  test('shows who lost the stock on the line, and who took it over it', () => {
    const ko = story.kos.find(({ killer, victim }) => killer !== null && killer !== victim)
    const markup = renderToStaticMarkup(<KoMarks story={{ ...story, kos: ko ? [ko] : [] }} found={null} />)
    const [face, over] = markup.match(/<img[^>]*>/g) ?? []

    const artOf = (slot: number | null | undefined) => {
      const player = story.players.find((each) => each.slot === slot)

      return player ? legendAvatarUrl(player.legendKey, player.skinId) : 'nobody'
    }

    expect(face).toContain(artOf(ko?.victim))
    expect(over).toContain(artOf(ko?.killer))
  })

  test('takes the faces of the other KOs off the line, and leaves its own where it was', () => {
    const [ko] = story.kos.slice(-1)
    const moment = moments.find((each) => each.ko === ko)
    const facesOf = (html: string) => html.match(/<button.*?<\/button>/g) ?? []
    const all = facesOf(renderToStaticMarkup(<KoMarks story={story} found={null} />))
    const found = moment ? [{ moment, foundMs: moment.startMs }] : []
    const shown = facesOf(renderToStaticMarkup(<KoMarks story={story} found={found} />))
    const placeOf = (face: string | undefined) => face?.match(/style="[^"]*"/)?.[0]

    expect(all).toHaveLength(story.kos.length)
    expect(shown).toHaveLength(1)
    expect(placeOf(shown[0])).toBe(placeOf(all.at(-1)))
    expect(facesOf(renderToStaticMarkup(<KoMarks story={story} found={[]} />))).toEqual([])
  })
})

describe('picking', () => {
  test('narrows by groups together, and a second press takes one off', () => {
    const [ada] = options.by
    const both = toggled(toggled([], ada), sword.weapon)

    expect(both).toEqual([ada, sword.weapon])
    expect(toggled(both, sword.moves[0])).toEqual([ada, sword.moves[0]])
    expect(toggled(both, ada)).toEqual([sword.weapon])
  })

  test('tells the hits it is about from the others only for a move', () => {
    const [move] = sword.moves
    const hit = moments.flatMap(({ hits }) => hits).find((each) => move.isHit?.(each))

    expect(hit?.code).toBe(move.label)
    expect(hitTestOf([move])).toBe(move.isHit ?? null)
    expect(hitTestOf([options.result[0]])).toBeNull()
  })
})
