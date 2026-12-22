import { describe, expect, test } from 'bun:test'
import { renderToString } from 'react-dom/server'
import { LazyMatchPage } from '../src/components/match/lazy-match-page'
import { MatchByKind } from '../src/components/match/MatchByKind'
import { matchDetailOf } from './match-fixtures'

describe('the match page with ?player=viewer on the server', () => {
  test('renders the viewer frame without a browser', async () => {
    const art = { state: 'ready' as const, manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test/' }
    const page = <MatchByKind match={matchDetailOf('duel-a', art)} isViewer />

    await LazyMatchPage.preload?.()

    // the first render asks for the viewer, which a streamed page would wait for, and keeps its place meanwhile
    expect(renderToString(page)).toContain('data-viewer-room')
    await import('../src/components/match/viewer/ViewerReplay')
    await Bun.sleep(0)

    expect(typeof window).toBe('undefined')
    expect(renderToString(page)).toContain('class="btv"')
  })
})
