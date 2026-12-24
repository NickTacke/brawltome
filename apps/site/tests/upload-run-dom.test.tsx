import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { MatchDetailContract } from '@brawltome/contracts'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { act, StrictMode } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { UploadAction } from '../src/components/matches/head/HeadActions'
import { MatchView } from '../src/components/matches/MatchView'
import type { UploadRun } from '../src/components/matches/upload/upload-run'
import { createUploadRun, noUpload } from '../src/components/matches/upload/upload-run'
import type { ReplayUpload } from '../src/components/matches/upload/use-replay-upload'
import { useReplayUpload } from '../src/components/matches/upload/use-replay-upload'
import { warnBeforeClosing } from '../src/components/matches/upload/warn-before-closing'
import { routeTree } from '../src/routeTree.gen'
import type { UploadAnswer } from '../src/server/replay-data'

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

const filesOf = (count: number) => Array.from({ length: count }, (_, index) => new File(['x'], `${index + 1}.replay`))

const takenOf = (files: File[]): UploadAnswer => ({
  kind: 'uploaded',
  outcomes: files.map(({ name }) => ({
    uploadId: null,
    fileName: name,
    status: 'queued',
    matchId: null,
    rejection: null,
  })),
})

const refusedOf = (files: File[]): UploadAnswer => ({
  kind: 'uploaded',
  outcomes: files.map(({ name }) => ({
    uploadId: null,
    fileName: name,
    status: 'rejected',
    matchId: null,
    rejection: 'not-a-replay',
  })),
})

// answers one batch each time it is told to
function slowRun(answerOf: (files: File[]) => UploadAnswer) {
  const answers: Array<() => void> = []

  const run = createUploadRun({
    send: (files) => {
      const { promise, resolve } = Promise.withResolvers<UploadAnswer>()

      answers.push(() => resolve(answerOf(files)))

      return promise
    },
    waitForRoom: async () => {},
    warnBeforeClosing,
  })

  const answerNext = () => act(async () => answers.shift()?.())

  return { run, answerNext }
}

let upload: ReplayUpload
let refreshes = 0

const refresh = async () => {
  refreshes += 1
}

function Page({ run, onRender }: { run: UploadRun; onRender: typeof keep }) {
  onRender(useReplayUpload(refresh, run))

  return null
}

function keep(latest: ReplayUpload): void {
  upload = latest
}

// longer than the page waits before it takes leaving for final
const settle = () => act(async () => Bun.sleep(5))

async function openPage(run: UploadRun): Promise<void> {
  await act(async () =>
    root.render(
      <StrictMode>
        <Page run={run} onRender={keep} />
      </StrictMode>,
    ),
  )

  await settle()
}

async function leavePage(): Promise<void> {
  await act(async () => root.render(null))
  await settle()
}

function asksBeforeClosing(): boolean {
  return !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
}

describe('an upload', () => {
  test('goes on while the visitor is on another page, and is there when they come back', async () => {
    const { run, answerNext } = slowRun(takenOf)

    await openPage(run)
    await act(async () => void upload.upload(filesOf(50)))
    await answerNext()
    expect(upload).toMatchObject({ isUploading: true, sentCount: 20, totalCount: 50 })

    await leavePage()
    await answerNext()
    await openPage(run)
    expect(upload).toMatchObject({ isUploading: true, sentCount: 40, totalCount: 50 })
    expect(asksBeforeClosing()).toBe(true)

    refreshes = 0
    await answerNext()
    expect(upload.isUploading).toBe(false)
    expect(refreshes).toBeGreaterThan(0)
    expect(asksBeforeClosing()).toBe(false)
  })

  test('that ended on another page still says what wasn’t taken, until the visitor leaves again', async () => {
    const { run, answerNext } = slowRun(refusedOf)

    await openPage(run)
    await act(async () => void upload.upload(filesOf(2)))
    await leavePage()
    await answerNext()

    await openPage(run)
    expect(upload.refusals).toHaveLength(2)

    await leavePage()
    refreshes = 0
    await openPage(run)
    expect(upload.refusals).toEqual([])
    expect(refreshes).toBe(0)
  })

  test('runs alone: files picked meanwhile aren’t mixed into it', async () => {
    const { run, answerNext } = slowRun(takenOf)

    await openPage(run)
    await act(async () => void upload.upload(filesOf(3)))
    await act(async () => void upload.upload(filesOf(9)))
    expect(upload.totalCount).toBe(3)

    await answerNext()
    expect(upload.isUploading).toBe(false)
  })

  test('that breaks off can be started again', async () => {
    const run = createUploadRun({
      send: async () => {
        throw new Error('no form')
      },
      waitForRoom: async () => {},
      warnBeforeClosing,
    })

    await expect(run.upload(filesOf(2))).rejects.toThrow('no form')
    expect(run.get().isUploading).toBe(false)
    expect(asksBeforeClosing()).toBe(false)
  })

  test('counts on its button, unless the api takes it in one go', async () => {
    const show = (totalCount: number) =>
      renderToStaticMarkup(
        <UploadAction upload={{ ...noUpload, isUploading: true, sentCount: 1, totalCount, upload: async () => {} }} />,
      )

    expect(show(90)).toContain('1 of 90')
    expect(show(20)).toContain('Uploading…')
  })

  test('isn’t ended by a player’s link on a plain match page', async () => {
    const match = {
      players: [{ slot: 1, brawlhallaId: 7, legendName: 'Kor' }],
      isReliable: true,
      replay: {},
      parsedAt: '2026-12-22',
    }

    const router = createRouter({ routeTree, history: createMemoryHistory() })

    await act(async () =>
      root.render(
        <RouterContextProvider router={router}>
          <MatchView match={match as unknown as MatchDetailContract} />
        </RouterContextProvider>,
      ),
    )

    // only a link the router takes over leaves the tab's document as it is
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })

    await act(async () => container.querySelector('a[href="/player/7"]')?.dispatchEvent(click))
    expect(click.defaultPrevented).toBe(true)
  })
})
