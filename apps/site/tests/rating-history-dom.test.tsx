import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { Ladder } from '../src/components/player/chart-lines'
import { RatingHistory } from '../src/components/player/RatingHistory'

let root: Root
let container: HTMLElement

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

function point(at: string, games: number, rating: number) {
  return { at, region: 'EU', rating, peakRating: rating, tier: 'Gold 1', wins: games, games }
}

const team: Ladder = {
  mode: '2v2',
  partner: { brawlhallaId: 8, name: 'Eight' },
  before: null,
  points: [point('2026-12-20T18:00:00.000Z', 10, 1500), point('2026-12-21T18:00:00.000Z', 14, 1530)],
  sessions: null,
}

const soloQueue: Ladder = {
  mode: 'solo2v2',
  partner: null,
  before: null,
  points: [point('2026-12-22T18:00:00.000Z', 3, 1400)],
  sessions: null,
}

const seasonRatings = [
  { ...point('', 5, 1700), recordedAt: '2026-12-20T18:00:00.000Z' },
  { ...point('', 9, 1740), recordedAt: '2026-12-22T18:00:00.000Z' },
]

async function show(history: typeof seasonRatings, ladders: Ladder[]) {
  await act(async () => {
    root.render(
      <RatingHistory
        playerId={7}
        history={history}
        seasonStarts={[{ season: 43, startsAt: '2026-12-16T14:00:00.000Z' }]}
        ladders={ladders}
        matches={[]}
        loadedAt="2026-12-23T12:00:00.000Z"
      />,
    )
  })
}

function buttonNamed(text: string): HTMLElement {
  const button = [...container.querySelectorAll('button')].find((each) => each.textContent?.includes(text))

  if (!button) {
    throw new Error(`find the button "${text}": the page has none`)
  }

  return button
}

async function click(text: string) {
  await act(async () => buttonNamed(text).click())
}

function graphLabel(): string | null | undefined {
  return container.querySelector('[role="img"]')?.getAttribute('aria-label')
}

describe('rating history', () => {
  test('opens on 1v1 and changes to another ladder', async () => {
    await show(seasonRatings, [team])

    expect(graphLabel()).toBe('Rating of Season 43, from 1700 to 1740')

    await click('2v2')

    expect(graphLabel()).toBe('Rating of Eight, from 1500 to 1530')
  })

  test('a recent 2v2 brings up the graph of its team', async () => {
    await show(seasonRatings, [team])
    await click('2v2 with Eight')

    expect(graphLabel()).toBe('Rating of Eight, from 1500 to 1530')
  })

  test('a picked one stays marked until another graph is chosen', async () => {
    await show(seasonRatings, [team])
    await click('2v2 with Eight')

    expect(buttonNamed('2v2 with Eight').getAttribute('aria-pressed')).toBe('true')

    await click('1v1')

    expect(buttonNamed('2v2 with Eight').getAttribute('aria-pressed')).toBe('false')
  })

  test('a player without 1v1 opens on the ladder that has a line', async () => {
    await show([], [soloQueue, team])

    expect(graphLabel()).toBe('Rating of Eight, from 1500 to 1530')
  })

  test('a ladder seen once says when its line starts', async () => {
    await show([], [soloQueue])

    expect(graphLabel()).toBeUndefined()
    expect(container.textContent).toContain('The line starts after the next ranked games.')
  })

  test('a player nothing is known about has no section', async () => {
    await show([], [])

    expect(container.innerHTML).toBe('')
  })
})
