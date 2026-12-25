import { describe, expect, test } from 'bun:test'
import { MatchByKind } from '../src/components/match/MatchByKind'
import type { InsightsFixture } from './match-fixtures'
import { matchDetailOf } from './match-fixtures'
import { renderWithRoutes } from './render-in-router'

const art = { state: 'ready' as const, manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test/' }

function render(name: InsightsFixture): string {
  return renderWithRoutes(<MatchByKind match={matchDetailOf(name, art)} />)
}

describe('the match page on the server', () => {
  test('has the result, the replay and its timeline without a browser', () => {
    const html = render('duel-a')

    expect(typeof window).toBe('undefined')
    expect(html).toContain('Player B')
    expect(html).toContain('class="btv')
    // the line is there at once with its KOs, and seeks when the replay can play
    expect(html).toContain('aria-label="KOs"')
    expect(html).not.toContain('aria-label="Seek"')
  })

  test('says that it is not finished', () => {
    expect(render('duel-a')).toContain('title="Work in progress"')
  })

  test('has both teams of a 2v2', () => {
    const html = render('doubles-a')

    for (const name of ['Player A', 'Player B', 'Player C', 'Player D']) {
      expect(html).toContain(name)
    }
  })
})
