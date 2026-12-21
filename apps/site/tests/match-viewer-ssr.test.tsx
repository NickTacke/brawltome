import { describe, expect, test } from 'bun:test'
import { renderToString } from 'react-dom/server'
import { MatchByKind } from '../src/components/match/MatchByKind'
import { matchDetailOf } from './match-fixtures'

describe('the match page with ?player=viewer on the server', () => {
  test('renders the viewer frame without a browser', () => {
    const art = { state: 'ready' as const, manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test/' }
    const html = renderToString(<MatchByKind match={matchDetailOf('duel-a', art)} isViewer />)

    expect(typeof window).toBe('undefined')
    expect(html).toContain('class="btv"')
  })
})
