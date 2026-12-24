import { describe, expect, test } from 'bun:test'
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { renderToStaticMarkup } from 'react-dom/server'
import type { FixedTeam, SoloQueueEntry } from '../src/components/player/side-summary'
import { TwoVsTwo } from '../src/components/player/TwoVsTwo'
import type { HomeLadders } from '../src/server/home-ladders'
import { ladderWith } from './stats-fixtures'

const noLadders = { '2v2': null, solo2v2: null }

const playedSolo: SoloQueueEntry = {
  rating: 1313,
  peakRating: 1324,
  tier: 'Silver 4',
  wins: 1,
  games: 2,
  secondPlayerId: 0,
  teamName: 'Someone',
  region: 'US-E',
  globalRank: null,
}

describe('Ranked 2v2 solo queue', () => {
  test('a player who never played solo queue is shown as unranked there', () => {
    const html = renderToStaticMarkup(<TwoVsTwo teams={[]} soloQueue={[]} playerId={7} homeLadders={noLadders} />)

    expect(html).toContain('Solo queue')
    expect(html).toContain('Unranked')
    expect(html).toContain('/images/banners/Unranked.png')
    expect(html).toContain('No games this season')
  })

  test('an unranked solo queue shows no rating or win rate', () => {
    const html = renderToStaticMarkup(<TwoVsTwo teams={[]} soloQueue={[]} playerId={7} homeLadders={noLadders} />)

    expect(html).not.toContain('Peak')
    expect(html).not.toContain('% of')
  })

  test('a played solo queue keeps its rating and win rate', () => {
    const html = renderToStaticMarkup(
      <TwoVsTwo teams={[]} soloQueue={[playedSolo]} playerId={7} homeLadders={noLadders} />,
    )

    expect(html).toContain('Silver 4')
    expect(html).toContain('1,313')
    expect(html).toContain('50.0%')
  })
})

describe('Ranked 2v2 places', () => {
  const { players } = ladderWith({ 1300: 900, 1500: 60, 1900: 40 })

  const ladders: Pick<HomeLadders, '2v2' | 'solo2v2'> = {
    '2v2': { mode: '2v2', region: 'EU', players },
    solo2v2: { mode: 'solo2v2', region: 'US-E', players },
  }

  const { secondPlayerId: _, ...played } = { ...playedSolo, games: 20 }
  const team: FixedTeam = { ...played, brawlhallaIdOne: 7, brawlhallaIdTwo: 8, teamName: 'Seven+Eight', rating: 1905 }

  function placesOf(teams: FixedTeam[], soloQueue: SoloQueueEntry[]) {
    // the partner's name is a link, which needs a router
    const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory() })

    const html = renderToStaticMarkup(
      <RouterContextProvider router={router}>
        <TwoVsTwo {...{ teams, soloQueue }} playerId={7} homeLadders={ladders} />
      </RouterContextProvider>,
    )

    return [...html.matchAll(/aria-label="([^"]* of 1,000 [^"]*)"/g)].map(([, label]) => label)
  }

  test('counts a team among teams and solo queue among players', () => {
    expect(placesOf([team], [{ ...playedSolo, rating: 1500, games: 20 }])).toEqual([
      'Top 4.0% of 1,000 ranked teams in EU',
      'Top 10% of 1,000 solo queue players in US-E',
    ])
  })

  test('has no place before ten games', () => {
    expect(placesOf([], [{ ...playedSolo, games: 9 }])).toEqual([])
  })
})
