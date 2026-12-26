import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import * as gamePlayer from '@brawltome/game-player'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { act } from 'react'
import type { LearnSearch } from '../src/components/learn/learn-search'
import { installDomRoot } from './dom'
import { codex } from './learn-fixtures'

const page = installDomRoot({ url: 'http://localhost/learn' })
let player: ReturnType<typeof spyOn<typeof gamePlayer, 'GamePlayer'>>

beforeEach(() => {
  localStorage.clear()
  player = spyOn(gamePlayer, 'GamePlayer')

  // no game ever comes in, as only the page around it is looked at
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(() => new Promise<Response>(() => {}), { preconnect: () => {} }),
  )
})

afterEach(() => {
  mock.restore()
})

async function open(address = '/learn'): Promise<void> {
  const { LearnPage } = await import('../src/components/learn/LearnPage')
  const rootRoute = createRootRoute({ component: Outlet })

  const learnRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/learn',
    validateSearch: (search: LearnSearch) => search,
    component: Learn,
  })

  function Learn() {
    const search = learnRoute.useSearch()
    const navigate = learnRoute.useNavigate()

    return (
      <LearnPage
        gameUrl="http://game.test/"
        codex={codex}
        search={search}
        onFilter={(filtered) => void navigate({ search: filtered })}
      />
    )
  }

  const router = createRouter({
    routeTree: rootRoute.addChildren([learnRoute]),
    history: createMemoryHistory({ initialEntries: [address] }),
  })

  await act(async () => {
    await router.load()
    page.root.render(<RouterProvider router={router} />)
  })
}

const text = () => page.container.textContent
const title = () => page.container.querySelector('h1')?.textContent
const tiles = () => [...page.container.querySelectorAll<HTMLElement>('[data-entry]')]
const tileIds = () => tiles().map(({ dataset }) => dataset.entry)
const bars = () => [...page.container.querySelectorAll<HTMLElement>('[data-try]')].map(({ dataset }) => dataset.try)
const playerProps = () => player.mock.lastCall?.[0]

async function click(name: string): Promise<void> {
  const found = [...page.container.querySelectorAll<HTMLElement>('a, button')].find(
    (one) => one.getAttribute('aria-label') === name || one.textContent?.startsWith(name),
  )

  if (!found) {
    throw new Error(`nothing to click called ${name}`)
  }

  await act(async () => found.click())
}

const finishTry = (kind: 'landed' | 'dropped') => act(async () => playerProps()?.onVerdict?.({ kind, text: '' }))

describe('the front', () => {
  test('has the three exercises and the strings of Sword, and no player', async () => {
    await open()

    expect(title()).toBe('Learn')
    expect(page.container.querySelectorAll('canvas')).toHaveLength(3)
    expect(tileIds()).toEqual(['sword-often', 'sword-rare', 'sword-slight-nlight'])
    expect(player).not.toHaveBeenCalled()
  })

  test('filters the codex by weapon and by their damage', async () => {
    await open()
    await click('Hammer')
    await click('100%')

    expect(tiles().map(({ dataset }) => [dataset.entry, dataset.dimmed])).toEqual([
      ['hammer-short', 'true'],
      ['hammer-long', 'false'],
    ])
  })

  test('says so for a weapon with too few matches', async () => {
    await open('/learn?weapon=greatsword')

    expect(text()).toContain('Greatsword · 73 follow-ups in 19 matches. Too few to say anything yet.')
    expect(tileIds()).toEqual([])
    expect(text()).not.toContain('Their damage')
  })
})

describe('an exercise', () => {
  test('starts with the click on its picture, and only shows itself for a link', async () => {
    await open()
    await click('Get back')

    expect(title()).toBe('Get back')
    expect(playerProps()).toMatchObject({ exercise: 'recover', startsPlaying: true, speed: 1 })
  })

  test('does not start by itself', async () => {
    await open('/learn?do=punish')

    expect(playerProps()).toMatchObject({ exercise: 'punish', startsPlaying: false })
  })

  test('counts its tries, and the front has them too', async () => {
    await open('/learn?do=dodge-read')
    expect(bars()).toEqual([])

    await finishTry('landed')
    await finishTry('dropped')

    expect(bars().filter(Boolean)).toEqual(['true', 'false'])
    expect(text()).toContain('1 of 2')

    await click('Learn')
    expect(text()).toContain('Last time: Catch the dodge, 1 of 2.')
  })
})

describe('a string', () => {
  test('is played when the game has it as a combo', async () => {
    await open('/learn?combo=sword-often')

    expect(title()).toBe('dLight > jump > dAir')
    expect(playerProps()).toMatchObject({ combo: 'sword-often', isNeutralFirst: true })

    await click('0.5x')
    await click('Side')
    expect(playerProps()).toMatchObject({ speed: 0.5, isNeutralFirst: false })
  })

  test('is watched when it was only counted', async () => {
    await open('/learn?entry=gauntlets-slight-rec')

    expect(title()).toBe('sLight > Rec')
    expect(text()).toContain('They can dodge it. 0 of 55')
    expect(text()).toContain("You can't play Gauntlets here yet. Sword and Hammer you can.")
    expect(player).not.toHaveBeenCalled()
  })

  test('that is not there gives the front', async () => {
    await open('/learn?combo=gauntlets-slight-rec')

    expect(title()).toBe('Learn')
  })
})
