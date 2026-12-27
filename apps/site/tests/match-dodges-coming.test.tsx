import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import type { MatchPlayer } from '../src/components/match/match-players'
import { matchPlayersOf } from '../src/components/match/match-players'
import { DodgesSection } from '../src/components/match/page/below/DodgesSection'
import { readMatchStory } from '../src/components/match/page/match-story'
import { StillsContext } from '../src/components/match/page/replay/stills'
import { readTeamKoMatch } from './match-fixtures'

const { insights } = readTeamKoMatch()
const story = readMatchStory(insights, [])
const [first] = matchPlayersOf(insights)

if (!first) {
  throw new Error('the fixture has players')
}

const dodger: MatchPlayer = { ...first, player: { ...first.player, dodges: 12 } }
const still: MatchPlayer = { ...first, player: { ...first.player, dodges: 0 } }

function sectionOf(picked: MatchPlayer, canDraw: boolean): string {
  const stills = { viewer: null, canDraw, artState: 'loading' as const, looksChanged: 0 }

  return renderToStaticMarkup(
    <StillsContext value={stills}>
      <DodgesSection story={story} replay={null} picked={picked} />
    </StillsContext>,
  )
}

describe('the dodges before the replay is there', () => {
  test('hold their place while it may still come', () => {
    expect(sectionOf(dodger, true)).toContain('Dodges')
  })

  test('leave no empty place for a replay that never comes', () => {
    expect(sectionOf(dodger, false)).toBe('')
  })

  test('leave no empty place for a player who never dodged', () => {
    expect(sectionOf(still, true)).toBe('')
  })
})
