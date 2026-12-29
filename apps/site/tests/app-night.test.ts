import { describe, expect, test } from 'bun:test'
import { nightAt, ranks } from '../src/components/desktop-app/night'
import { bandAt } from '../src/components/player/player-format'

describe('the night on the app page', () => {
  test.each([...ranks])('keeps every Elo in the picked rank: %s', (rank) => {
    const { you, matches } = nightAt(rank)

    const ratings = matches.flatMap(({ standing, opponents, teammate, eloBefore, eloAfter, own2v2 }) => [
      standing.rating,
      standing.peakRating,
      eloBefore,
      eloAfter,
      ...opponents.flatMap(({ ownRating }) => ownRating ?? []),
      ...(teammate ? [teammate.rating] : []),
      ...(own2v2 ? [own2v2.before, own2v2.after] : []),
    ])

    const names = new Set([you.rating, ...ratings].map((rating) => bandAt(rating).name))

    // by Elo a Valhallan player is Diamond, the rank is a place on the ladder
    expect([...names]).toEqual([rank === 'Valhallan' ? 'Diamond' : rank])
  })
})
