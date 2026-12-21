import { describe, expect, test } from 'bun:test'
import { fetchLeaderboardPage } from '../source/brawlhalla-v1-client'
import { realShapedRows } from './leaderboard-page-fixtures'

describe('V1 ranked leaderboard client', () => {
  test('uses the exact bounded V1 game_mode values and never requests Global', async () => {
    const urls: string[] = []
    const modes = ['1v1', '2v2', 'solo2v2', '3v3'] as const

    const fetcher = async (input: RequestInfo | URL) => {
      urls.push(String(input))
      const mode = modes[urls.length - 1]

      return new Response(JSON.stringify({ rankings: [realShapedRows[mode]], total_pages: 1 }))
    }

    for (const mode of modes) {
      await fetchLeaderboardPage({ mode, region: 'JPN', page: 1 }, { fetcher })
    }

    expect(urls).toEqual([
      'https://api.brawlhalla.com/v1/leaderboard/ranked?region=JPN&game_mode=1v1&page=1&max_results=50&leaderboard=prod',
      'https://api.brawlhalla.com/v1/leaderboard/ranked?region=JPN&game_mode=2v2&page=1&max_results=50&leaderboard=prod',
      'https://api.brawlhalla.com/v1/leaderboard/ranked?region=JPN&game_mode=solo_2v2&page=1&max_results=50&leaderboard=prod',
      'https://api.brawlhalla.com/v1/leaderboard/ranked?region=JPN&game_mode=3v3&page=1&max_results=50&leaderboard=prod',
    ])

    await expect(fetchLeaderboardPage({ mode: '3v3', region: 'all' as never, page: 1 }, { fetcher })).rejects.toThrow()
    expect(urls).toHaveLength(modes.length)
  })

  test('reports provider Retry-After before classifying a rate limit for durable retry', async () => {
    const backoffs: number[] = []

    await expect(
      fetchLeaderboardPage(
        { mode: '1v1', region: 'EU', page: 1 },
        {
          fetcher: async () => new Response('busy', { status: 429, headers: { 'retry-after': '12' } }),
          onRateLimited: async (seconds) => {
            backoffs.push(seconds)
          },
        },
      ),
    ).rejects.toMatchObject({ code: 'source_rate_limited', retryable: true })

    expect(backoffs).toEqual([13])
  })

  test('classifies response drift and transport failures for durable retries', async () => {
    const malformed = () => Promise.resolve(new Response(JSON.stringify({ rankings: [{}], total_pages: 1 })))
    const unavailable = () => Promise.resolve(new Response('busy', { status: 503 }))
    const missing = () => Promise.resolve(new Response('nope', { status: 404 }))

    await expect(
      fetchLeaderboardPage({ mode: '3v3', region: 'EU', page: 1 }, { fetcher: malformed }),
    ).rejects.toMatchObject({
      code: 'source_contract_invalid',
      retryable: false,
    })

    await expect(
      fetchLeaderboardPage({ mode: '3v3', region: 'EU', page: 1 }, { fetcher: unavailable }),
    ).rejects.toMatchObject({
      code: 'source_unavailable',
      retryable: true,
    })

    await expect(
      fetchLeaderboardPage({ mode: '3v3', region: 'EU', page: 1 }, { fetcher: missing }),
    ).rejects.toMatchObject({
      code: 'source_not_found',
      retryable: false,
    })
  })
})
