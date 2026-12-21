import { describe, expect, test } from 'bun:test'
import { areaIconOf, renderIcon } from '../src/docs/icons'

describe('docs icons', () => {
  test('gives the replay area its own icon', () => {
    expect(areaIconOf('replay-api')).toBe('clapperboard')
  })

  test('refuses an area without an icon, so a new area cannot ship without one', () => {
    expect(() => areaIconOf('players')).toThrow('the area "players" has no icon')
  })

  test('draws an icon hidden from screen readers, in the text colour', () => {
    const svg = renderIcon('magnifier')

    expect(svg).toStartWith('<svg class="icon"')
    expect(svg).toContain('aria-hidden="true"')
    expect(svg).toContain('stroke="currentColor"')
  })
})
