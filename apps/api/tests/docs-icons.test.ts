import { describe, expect, test } from 'bun:test'
import { areaIconOf, renderIcon } from '../src/docs/icons'

describe('docs icons', () => {
  test('gives every area its own icon', () => {
    expect(areaIconOf('replays')).toBe('filePlay')
    expect(areaIconOf('players')).toBe('users')
    expect(areaIconOf('legends')).toBe('crown')
    expect(areaIconOf('guilds')).toBe('shield')
  })

  test('refuses an area without an icon, so a new area cannot ship without one', () => {
    expect(() => areaIconOf('tournaments')).toThrow('the area "tournaments" has no icon')
  })

  test('draws an icon hidden from screen readers, in the text colour', () => {
    const svg = renderIcon('magnifier')

    expect(svg).toStartWith('<svg class="icon"')
    expect(svg).toContain('aria-hidden="true"')
    expect(svg).toContain('stroke="currentColor"')
  })
})
