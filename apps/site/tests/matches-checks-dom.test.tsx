import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from 'bun:test'
import type { MyReplayContract } from '@brawltome/contracts'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, useEffect } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { ListFilter, MatchesPage, Queue } from '../src/components/matches/matches-model'
import { useChecksWhileReading } from '../src/components/matches/upload/use-checks-while-reading'
import { useFreshPage } from '../src/components/matches/use-fresh-page'

type SignedInPage = Extract<MatchesPage, { kind: 'signedIn' }>
type LoadPage = Parameters<typeof useFreshPage>[2]

const startedAt = new Date('2026-12-22T12:00:00.000Z')

let root: Root
let container: HTMLElement
let isHidden = false

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => isHidden })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  jest.useFakeTimers({ now: startedAt })
  isHidden = false
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  jest.useRealTimers()
})

function pageWith(status: MyReplayContract['status']): SignedInPage {
  const replay: MyReplayContract = {
    uploadId: '0b0c8f3e-1111-4a6b-9f00-123456789abc',
    fileName: 'Terminus.replay',
    status,
    rejection: null,
    matchId: null,
    createdAt: startedAt.toISOString(),
  }

  return {
    kind: 'signedIn',
    canUpload: true,
    verifySteamUrl: '',
    replays: [replay],
    mine: { player: null, record: null, matches: [], nextCursor: null },
    recent: { matches: [], nextCursor: null },
    older: null,
    loadedAt: new Date().toISOString(),
  }
}

function Checks({ routePage, loadPage }: { routePage: SignedInPage; loadPage: LoadPage }) {
  const { page, refresh } = useFreshPage(routePage, {}, loadPage)
  const replays = page.kind === 'signedIn' ? page.replays : []

  useChecksWhileReading(replays, refresh)

  return replays.map((replay) => replay.status).join(' ')
}

async function show(loadPage: LoadPage): Promise<void> {
  const routePage = pageWith('waiting')

  await act(async () => root.render(<Checks routePage={routePage} loadPage={loadPage} />))
}

async function pass(ms: number): Promise<void> {
  await act(async () => {
    jest.advanceTimersByTime(ms)
  })
}

describe('while a replay is read', () => {
  test('a check without an answer leaves the page, and the next one goes on', async () => {
    const answers = [async () => pageWith('parsing'), async () => pageWith('done')]
    let checks = 0

    await show(async () => {
      checks += 1

      if (checks === 1) {
        throw new Error('no answer')
      }

      return (answers[checks - 2] ?? (async () => pageWith('done')))()
    })

    await pass(3000)
    expect([checks, container.textContent]).toEqual([1, 'waiting'])

    await pass(3000)
    expect(container.textContent).toBe('parsing')

    await pass(3000)
    expect(container.textContent).toBe('done')

    await pass(60_000)
    expect(checks).toBe(3)
  })

  test('nothing is checked in a hidden tab, and at once when it is seen again', async () => {
    let checks = 0

    await show(async () => {
      checks += 1

      return pageWith('waiting')
    })

    isHidden = true
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    await pass(60_000)
    expect(checks).toBe(0)

    isHidden = false
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    expect(checks).toBe(1)
  })
})

type StatusesProps = { routePage: SignedInPage; filter: ListFilter; loadPage: LoadPage }
type Refresh = ReturnType<typeof useFreshPage>['refresh']

describe('a refresh from before another queue or text was picked', () => {
  // as an upload does, this keeps the refresh it began with
  let firstRefresh: Refresh | undefined

  function Statuses({ routePage, filter, loadPage }: StatusesProps) {
    const { page, refresh } = useFreshPage(routePage, filter, loadPage)

    useEffect(() => {
      firstRefresh ??= refresh
    }, [refresh])

    return page.kind === 'signedIn' ? page.replays.map((replay) => replay.status).join(' ') : ''
  }

  const pick = (queue: Queue, loadPage: LoadPage) => narrow({ queue }, loadPage)
  const search = (q: string, loadPage: LoadPage) => narrow({ q }, loadPage)

  async function narrow(filter: ListFilter, loadPage: LoadPage): Promise<void> {
    const routePage = { ...pageWith('done'), loadedAt: startedAt.toISOString() }

    await act(async () => root.render(<Statuses routePage={routePage} filter={filter} loadPage={loadPage} />))
  }

  beforeEach(() => {
    firstRefresh = undefined
  })

  test('asks for the queue on screen', async () => {
    const asked: Array<Queue | undefined> = []

    const loadPage: LoadPage = async ({ data }) => {
      asked.push(data.queue)

      return pageWith('waiting')
    }

    await pick('2v2', loadPage)
    await pick('1v1', loadPage)
    await pass(1000)
    await act(async () => firstRefresh?.())

    expect([asked, container.textContent]).toEqual([['1v1'], 'waiting'])
  })

  test('never puts the answer for an older text over the newer one', async () => {
    const answers: Array<() => void> = []

    const loadPage: LoadPage = ({ data }) =>
      new Promise((resolve) => {
        answers.push(() => resolve(pageWith(data.q === 'kelpo' ? 'waiting' : 'parsing')))
      })

    await search('kel', loadPage)
    await pass(1000)
    await act(async () => void firstRefresh?.())

    await search('kelpo', loadPage)
    await act(async () => answers[0]?.())
    expect(container.textContent).toBe('done')

    await act(async () => answers[1]?.())
    expect(container.textContent).toBe('waiting')
  })

  test('asks again when the queue changed before its answer came', async () => {
    const answers: Array<() => void> = []

    const loadPage: LoadPage = ({ data }) =>
      new Promise((resolve) => {
        answers.push(() => resolve(pageWith(data.queue === '1v1' ? 'waiting' : 'parsing')))
      })

    await pick('2v2', loadPage)
    await pass(1000)

    await act(async () => void firstRefresh?.())
    await pick('1v1', loadPage)
    await act(async () => answers[0]?.())
    expect(container.textContent).toBe('done')

    await act(async () => answers[1]?.())
    expect(container.textContent).toBe('waiting')
  })

  test('is made up for when its answer is newer than the page of the queue picked', async () => {
    const loadPage: LoadPage = async ({ data }) => pageWith(data.queue === '1v1' ? 'waiting' : 'parsing')

    await pick('2v2', loadPage)
    await pass(1000)
    await act(async () => firstRefresh?.())
    expect(container.textContent).toBe('parsing')

    await pick('1v1', loadPage)
    expect(container.textContent).toBe('waiting')
  })
})
