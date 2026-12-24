import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { Ranked } from '../src/components/player/Ranked'
import type { OneVsOne } from '../src/components/player/side-summary'
import type { HomeLadder } from '../src/server/home-ladders'
import { ladderWith } from './stats-fixtures'

const unplaced: OneVsOne = {
  rating: 2_412,
  peakRating: 2_450,
  tier: 'Diamond',
  wins: 500,
  games: 905,
  region: 'EU',
  globalRank: null,
  regionRank: null,
}

// tags stripped, so a rank and its board read as one phrase
function textOf(standing?: OneVsOne, homeLadder?: HomeLadder): string {
  const html = renderToStaticMarkup(<Ranked standing={standing} homeLadder={homeLadder} />)

  return html.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ')
}

describe('Ranked 1v1 placement', () => {
  test('shows the place in the region and in the world', () => {
    const text = textOf({ ...unplaced, regionRank: 61, globalRank: 184 })

    expect(text).toContain('#61 EU')
    expect(text).toContain('#184 Global')
    expect(text.indexOf('#61 EU')).toBeLessThan(text.indexOf('#184 Global'))
  })

  test('groups the digits of a place past a thousand', () => {
    expect(textOf({ ...unplaced, regionRank: 1_000, globalRank: null })).toContain('#1,000 EU')
  })

  test('shows the regional place alone for a player who is not on the global board', () => {
    const text = textOf({ ...unplaced, regionRank: 61 })

    expect(text).toContain('#61 EU')
    expect(text).not.toContain('Global')
  })

  test('shows the global place alone for a player who is not on the board of their region', () => {
    const text = textOf({ ...unplaced, globalRank: 184 })

    expect(text).toContain('#184 Global')
    expect(text).not.toContain('EU')
  })

  test('shows the global place alone when the profile has no region', () => {
    const text = textOf({ ...unplaced, region: null, regionRank: 61, globalRank: 184 })

    expect(text).toContain('#184 Global')
    expect(text).not.toContain('#61')
  })

  test('shows no place for a player on neither board', () => {
    const text = textOf(unplaced)

    expect(text).toContain('Diamond')
    expect(text).not.toContain('#')
  })

  test('shows no place for a player without games this season', () => {
    expect(textOf({ ...unplaced, games: 0, wins: 0, regionRank: 61, globalRank: 184 })).not.toContain('#')
  })

  test('shows no place for a player without ranked data', () => {
    expect(textOf()).not.toContain('#')
  })
})

describe('Ranked 1v1 share of the region', () => {
  const homeLadder: HomeLadder = {
    mode: '1v1',
    region: 'EU',
    players: ladderWith({ 1000: 300, 1200: 300, 1500: 300, 1800: 80, 2400: 20 }).players,
  }

  test('shows how high up the ladder the rating is', () => {
    const text = textOf({ ...unplaced, rating: 1_800 }, homeLadder)

    expect(text).toContain('Top 10% EU')
    expect(text).toContain('1,000 players with 10+ games')
  })

  test('counts who is behind for the lower half', () => {
    expect(textOf({ ...unplaced, rating: 1_200 }, homeLadder)).toContain('Better than 30% in EU')
  })

  test('never says the lowest rating is better than nobody', () => {
    expect(textOf({ ...unplaced, rating: 1_000 }, homeLadder)).toContain('Better than 0.1% in EU')
  })

  test('keeps the place of a player on the board, with their share in the card', () => {
    const text = textOf({ ...unplaced, regionRank: 5 }, homeLadder)

    expect(text).toContain('#5 EU')
    expect(text).not.toContain('Top 0.5% EU')
    expect(text).toContain('Top 0.5%')
  })

  test('names the places for screen readers too', () => {
    const placed = { ...unplaced, regionRank: 5, globalRank: 12 }
    const html = renderToStaticMarkup(<Ranked standing={placed} homeLadder={homeLadder} />)

    expect(html).toContain('aria-label="#5 EU, #12 Global, Top 0.5% of 1,000 ranked players in EU"')
  })

  test('counts nobody above the best rating as the very top', () => {
    expect(textOf({ ...unplaced, rating: 2_700 }, homeLadder)).toContain('Top 0.1% EU')
  })

  test('shows no share before the player is on the ladder', () => {
    expect(textOf({ ...unplaced, games: 9, wins: 3 }, homeLadder)).not.toContain('Top')
  })

  test('shows no share on a ladder with too few players', () => {
    expect(textOf(unplaced, { mode: '1v1', region: 'EU', players: ladderWith({ 1500: 99 }).players })).not.toContain(
      'Top',
    )
  })
})
