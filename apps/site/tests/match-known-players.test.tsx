import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { act } from 'react'
import { matchPlayersOf } from '../src/components/match/match-players'
import type { KnownPlayers } from '../src/components/match/opening-player'
import { readMatchStory } from '../src/components/match/page/match-story'
import { useReview } from '../src/components/match/page/review/use-review'
import { useKnownPlayers } from '../src/components/match/use-known-players'
import { MatchRow } from '../src/components/player/history/MatchRow'
import { playerMatches } from '../src/components/player/history/player-matches'
import { railAccount } from '../src/components/rail/use-rail-account'
import { routeTree } from '../src/routeTree.gen'
import { installDomRoot } from './dom'
import { readTeamKoMatch } from './match-fixtures'
import { matchPlayer, matchSummary } from './match-summary'

const page = installDomRoot()

afterEach(() => {
  mock.restore()
  window.history.replaceState(null, '')
})

function KnownPlayersText() {
  return <output>{JSON.stringify(useKnownPlayers())}</output>
}

const readKnown = (): KnownPlayers => JSON.parse(page.container.textContent ?? '')

describe('who is known to look at a match', () => {
  test('is the player whose page they came from, at once', async () => {
    spyOn(railAccount, 'loadOnce').mockReturnValue(new Promise(() => {}))
    window.history.replaceState({ cameFromPlayerId: 7 }, '')
    await act(async () => page.root.render(<KnownPlayersText />))

    expect(readKnown()).toEqual({ ownId: null, cameFromId: 7, isFinal: false })
  })

  test('is nobody in an entry that says something else, and final once the account is read', async () => {
    spyOn(railAccount, 'loadOnce').mockResolvedValue()
    window.history.replaceState({ cameFromPlayerId: 'seven' }, '')
    await act(async () => page.root.render(<KnownPlayersText />))

    expect(readKnown()).toEqual({ ownId: null, cameFromId: null, isFinal: true })
  })
})

test("a match on a player's page is opened with that player in the history entry, not in the address", async () => {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/player/10'] }) })
  const players = [matchPlayer(10, { slot: 1, team: 1 }), matchPlayer(20, { slot: 2, team: 2, isWinner: false })]
  const [match] = playerMatches([matchSummary('m1', players)], 10, [])

  if (!match) {
    throw new Error('the player has a match')
  }

  const navigate = spyOn(router, 'navigate').mockResolvedValue()

  await act(async () =>
    page.root.render(
      <RouterContextProvider router={router}>
        <MatchRow match={match} now={new Date()} />
      </RouterContextProvider>,
    ),
  )

  const link = page.container.querySelector<HTMLAnchorElement>('li[data-match="m1"] a')

  await act(async () => link?.click())
  expect(link?.getAttribute('href')).toBe('/match/m1')
  expect(navigate.mock.calls[0]?.[0]).toMatchObject({ state: { cameFromPlayerId: 10 } })
})

const { insights } = readTeamKoMatch()
const story = readMatchStory(insights)
const players = matchPlayersOf(insights)

const goTo = mock()
const stay = () => {}

function ReviewText({ known }: { known: KnownPlayers }) {
  const { picked, own, current, start } = useReview({ insights, story, known, goTo, onLeave: stay })

  return (
    <button type="button" onClick={start}>
      {JSON.stringify({ picked: picked?.slot, own: own?.slot, moment: current?.key ?? null })}
    </button>
  )
}

const showReview = (known: KnownPlayers) => act(async () => page.root.render(<ReviewText known={known} />))
const readShown = () => JSON.parse(page.container.textContent ?? '')

describe('a review that is watched', () => {
  test('keeps its player when the account is read after it began', async () => {
    await showReview({ ownId: null, cameFromId: null, isFinal: false })
    await act(async () => page.container.querySelector('button')?.click())

    const watched = readShown()
    const own = players.find(({ slot }) => slot !== watched.picked)

    expect(watched.moment).not.toBeNull()

    await showReview({ ownId: own?.player.brawlhallaId ?? null, cameFromId: null, isFinal: true })
    expect(readShown()).toEqual({ ...watched, own: own?.slot })
  })
})
