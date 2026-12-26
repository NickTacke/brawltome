import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { MatchDetailContract } from '@brawltome/contracts'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import type { ReactNode } from 'react'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { LazyMatchPage } from '../src/components/match/lazy-match-page'
import { MatchByKind } from '../src/components/match/MatchByKind'
import { slotColour } from '../src/components/match/match-styles'
import type { StageTools } from '../src/components/match/stage/stage-tools'
import { StageToolsContext } from '../src/components/match/stage/stage-tools'
// the page loads the viewer on demand; importing it here first keeps its download out of these tests' timing
import '../src/components/match/viewer/ViewerReplay'
import { matchDetailOf } from './match-fixtures'

type Art = MatchDetailContract['art']

const asked: string[] = []
const loadedManifests: string[] = []

// art checks never answer, and the old stage's art loader only records that it was asked
const tools: StageTools = {
  readMatchArt: () => new Promise<Art>(() => {}),
  artCheckEveryMs: 60_000,
  loadReplay: async (manifestUrl) => {
    loadedManifests.push(String(manifestUrl))

    return new Promise(() => {})
  },
  drawMoment: () => true,
}

let root: Root
let container: HTMLElement

const swappedGlobals = ['fetch', 'requestAnimationFrame', 'cancelAnimationFrame', 'IS_REACT_ACT_ENVIRONMENT'] as const

let globalsBefore: Map<string, PropertyDescriptor | undefined>

beforeAll(async () => {
  globalsBefore = new Map(swappedGlobals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))

  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

  // the timeline never finishes downloading, so the viewer stays on its loading frame
  globalThis.fetch = (async (url: string) => {
    asked.push(String(url))

    return new Promise<Response>(() => {})
  }) as unknown as typeof fetch

  globalThis.requestAnimationFrame = () => 0
  globalThis.cancelAnimationFrame = () => undefined

  await LazyMatchPage.preload?.()
})

afterAll(async () => {
  await GlobalRegistrator.unregister()

  for (const [name, descriptor] of globalsBefore) {
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor)
    } else {
      Reflect.deleteProperty(globalThis, name)
    }
  }
})

async function mount(element: ReactNode): Promise<void> {
  asked.length = 0
  loadedManifests.length = 0
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)

  await act(async () => {
    root.render(<StageToolsContext value={tools}>{element}</StageToolsContext>)
    await Bun.sleep(0)
  })
}

async function unmount(): Promise<void> {
  await act(async () => root.unmount())
  container.remove()
}

const readyArt: Art = { state: 'ready', manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test/' }

describe('the match page with ?player=viewer', () => {
  test('downloads the full timeline for the viewer and none of the old stage', async () => {
    const match = { ...matchDetailOf('duel-a', readyArt), mapPictureUrl: 'https://art.test/sheets/map.webp' }

    await mount(<MatchByKind match={match} isViewer />)

    expect(asked).toEqual(['/match/6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e6f/timeline/main-1/5'])
    expect(loadedManifests).toEqual([])
    expect(container.querySelector('.btv')).not.toBeNull()
    expect(container.querySelector('img[src="https://art.test/sheets/map.webp"]')).not.toBeNull()

    await unmount()
  })

  test('shows who plays in the site colours while the replay is read', async () => {
    const match = matchDetailOf('duel-a', { state: 'queued', manifestUrl: null, baseUrl: null })

    await mount(<MatchByKind match={match} isViewer />)

    const players = [...container.querySelectorAll<HTMLElement>('.btv-lineup-player')]
    const rings = players.map((player) => player.style.getPropertyValue('--btv-player'))

    expect(container.textContent).toContain('Reading replay')
    expect(rings).toEqual([slotColour(1), slotColour(2)])
    expect(container.querySelectorAll('.btv-lineup-portrait')).toHaveLength(2)

    await unmount()
  })

  test('a match without a timeline says it cannot be played', async () => {
    const match = { ...matchDetailOf('duel-a', readyArt), isRanked: false, queue: 'custom', timelinePath: null }

    await mount(<MatchByKind match={match} isViewer />)

    expect(container.textContent).toContain("Custom games can't be played back.")
    expect(asked).toEqual([])

    await unmount()
  })

  test('shows the damage lanes inside the viewer, under its control bar', async () => {
    await mount(<MatchByKind match={matchDetailOf('duel-a', readyArt)} isViewer />)

    expect(container.querySelector('.btv .btv-page [aria-label="Match time"]')).not.toBeNull()

    await unmount()
  })

  test('a review puts its stop buttons inside the viewer, under its control bar', async () => {
    await mount(<MatchByKind match={matchDetailOf('duel-a', readyArt)} isViewer />)

    const reviewButton = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Review')

    await act(async () => reviewButton?.click())

    expect(container.querySelector('.btv .btv-page [aria-label="Next stop"]')).not.toBeNull()

    await unmount()
  })

  test('without it the old page plays the old stage', async () => {
    await mount(<MatchByKind match={matchDetailOf('duel-a', readyArt)} isOldPage />)

    expect(container.querySelector('.btv')).toBeNull()
    expect(asked).toContain('/match/6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e6f/playback/main-1/1')

    await unmount()
  })
})
