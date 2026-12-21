import { describe, expect, test } from 'bun:test'
import { comingSoonFeatures } from '../src/components/coming-soon/features'
import { Route as LearnRoute } from '../src/routes/learn'
import { Route as MatchesRoute } from '../src/routes/matches'
import { Route as TournamentsRoute } from '../src/routes/tournaments'

type HeadHook = () => { meta: Array<{ title: string }> }

function titleOf(head: unknown): string {
  return (head as HeadHook)().meta[0]?.title ?? ''
}

describe('coming soon pages', () => {
  test('cover every rail item marked soon', () => {
    expect(Object.keys(comingSoonFeatures)).toEqual(['matches', 'learn', 'tournaments'])
  })

  test.each([
    [MatchesRoute, 'Matches | BrawlTome'],
    [LearnRoute, 'Learn | BrawlTome'],
    [TournamentsRoute, 'Tournaments | BrawlTome'],
  ])('%#: titles the page', (route, title) => {
    expect(titleOf(route.options.head)).toBe(title)
  })

  test('keeps the old site wording', () => {
    expect(comingSoonFeatures.tournaments.description).toBe(
      'Live brackets, results, and streams from Challengermode-hosted events. Players linked to their BrawlTome profiles. Approved organizers can host tournaments directly on BrawlTome',
    )
  })
})
