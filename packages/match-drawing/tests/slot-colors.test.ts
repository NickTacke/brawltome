import { expect, test } from 'bun:test'
import { isPlainColor, matchColors, playerColors, slotColor } from '../src/slot-colors'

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
