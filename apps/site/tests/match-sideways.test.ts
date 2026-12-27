import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compileClasses, sourceRoot } from './compile-classes'

const headerParts = ['page/ReplayPage.tsx', 'page/header/MatchHeader.tsx']

function classesOf(path: string): string[] {
  const source = readFileSync(join(sourceRoot, 'components/match', path), 'utf8')

  return source.split(/[\s'"`]+/).filter((word) => /^(max-lg|max-md|sideways):/.test(word))
}

describe('the match page on a phone held sideways', () => {
  test('is asked for by a low, wide screen only, never by a phone upright, a tablet or a desktop', async () => {
    const css = await compileClasses(['sideways:hidden'])

    expect(css).toContain('@media (35rem <= width < 64rem) and (height < 30rem) and (orientation: landscape)')
  })

  test('wins over what the narrow page says about the same part', async () => {
    const css = await compileClasses(headerParts.flatMap(classesOf))
    const lastNarrow = css.lastIndexOf(String.raw`.max-lg\:`)
    const firstSideways = css.indexOf(String.raw`.sideways\:`)

    expect(lastNarrow).toBeGreaterThan(0)
    expect(firstSideways).toBeGreaterThan(lastNarrow)
  })

  test('holds the stage to the screen’s height less its controls', async () => {
    const stage = classesOf('page/ReplayPage.tsx').find((name) => name.startsWith('sideways:grid-cols-'))
    const css = await compileClasses(stage ? [stage] : [])

    expect(css).toContain('grid-template-columns: minmax(0,calc((100svh - 48px) * 16 / 9)) minmax(10rem,1fr)')
  })

  test('has where it was played under the site’s menu, which stands over that column there', () => {
    const source = readFileSync(join(sourceRoot, 'components/match/page/header/MatchHeader.tsx'), 'utf8')
    const venue = /className="([^"]*)">\s*<Venue/.exec(source)?.[1]

    expect(venue).toContain('max-md:sideways:pt-19')
  })

  test('keeps no room for the download on a match without one', () => {
    const source = readFileSync(join(sourceRoot, 'components/match/page/header/MatchHeader.tsx'), 'utf8')
    const cell = /className="([^"]*)">\s*\{replayFile \?/.exec(source)?.[1]

    expect(cell).toContain('sideways:empty:hidden')
  })
})
