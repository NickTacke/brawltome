import { describe, expect, test } from 'bun:test'
import { TopGuilds } from '../src/components/home/TopGuilds'
import { TopPlayers } from '../src/components/home/TopPlayers'
import { renderWithRoutes } from './render-in-router'

describe("home's view all links", () => {
  test('top players opens the leaderboard on the board picked on Home', () => {
    const element = <TopPlayers entries={[]} filters={null} isLoading={false} isTeams={false} isRegionShown />
    const html = renderWithRoutes(element, '/?mode=2v2&region=EU')

    expect(html).toContain('href="/leaderboard?mode=2v2&amp;region=EU"')
  })

  test('top guilds opens the all-time order it shows', () => {
    const html = renderWithRoutes(<TopGuilds guilds={[]} />)

    expect(html).toContain('href="/leaderboard/guilds?by=allTime"')
  })
})
