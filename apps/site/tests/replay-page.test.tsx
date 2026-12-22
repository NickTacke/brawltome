import { describe, expect, test } from 'bun:test'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { renderToStaticMarkup } from 'react-dom/server'
import { MatchByKind } from '../src/components/match/MatchByKind'
import { LazyReplayPage } from '../src/components/match/page/lazy-replay-page'
import { routeTree } from '../src/routeTree.gen'
import type { InsightsFixture } from './match-fixtures'
import { matchDetailOf } from './match-fixtures'

const art = { state: 'ready' as const, manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test/' }

// the page's script first, which a streamed page would wait for
async function render(name: InsightsFixture): Promise<string> {
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  await LazyReplayPage.preload?.()

  return renderToStaticMarkup(
    <RouterContextProvider router={router}>
      <MatchByKind match={matchDetailOf(name, art)} />
    </RouterContextProvider>,
  )
}

describe('the match page on the server', () => {
  test('has the result, the replay and its timeline without a browser', async () => {
    const html = await render('duel-a')

    expect(typeof window).toBe('undefined')
    expect(html).toContain('Player B')
    expect(html).toContain('class="btv')
    expect(html).toContain('aria-label="Seek"')
  })

  test('says that it is not finished', async () => {
    expect(await render('duel-a')).toContain('title="Work in progress"')
  })

  test('has both teams of a 2v2', async () => {
    const html = await render('doubles-a')

    for (const name of ['Player A', 'Player B', 'Player C', 'Player D']) {
      expect(html).toContain(name)
    }
  })
})
