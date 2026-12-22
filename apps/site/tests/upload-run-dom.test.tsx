import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, StrictMode } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { UploadAction } from '../src/components/matches/head/HeadActions'
import type { UploadRun } from '../src/components/matches/upload/upload-run'
import { createUploadRun, noUpload } from '../src/components/matches/upload/upload-run'
import type { ReplayUpload } from '../src/components/matches/upload/use-replay-upload'
import { useReplayUpload } from '../src/components/matches/upload/use-replay-upload'
import type { UploadAnswer } from '../src/server/replay-data'

let root: Root

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  root = createRoot(document.createElement('div'))
})

afterEach(async () => {
  await act(async () => root.unmount())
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
  let warnings = 0

  const run = createUploadRun({
    send: (files) => {
      const { promise, resolve } = Promise.withResolvers<UploadAnswer>()

      answers.push(() => resolve(answerOf(files)))

      return promise
    },
    waitForRoom: async () => {},
    warnBeforeClosing: () => {
      warnings += 1

      return () => {
        warnings -= 1
      }
    },
  })

  const answerNext = () => act(async () => answers.shift()?.())

  return { run, answerNext, warningCount: () => warnings }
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

const openPage = (run: UploadRun) =>
  act(async () =>
    root.render(
      <StrictMode>
        <Page run={run} onRender={keep} />
      </StrictMode>,
    ),
  )

const leavePage = () =>
  act(async () => {
    root.render(null)
    await Bun.sleep(1)
  })

describe('an upload', () => {
  test('goes on while the visitor is on another page, and is there when they come back', async () => {
    const { run, answerNext, warningCount } = slowRun(takenOf)

    await openPage(run)
    await act(async () => void upload.upload(filesOf(50)))
    await answerNext()
    expect(upload).toMatchObject({ isUploading: true, sentCount: 20, totalCount: 50 })

    await leavePage()
    await answerNext()
    await openPage(run)
    expect(upload).toMatchObject({ isUploading: true, sentCount: 40, totalCount: 50 })
    expect(warningCount()).toBe(1)

    refreshes = 0
    await answerNext()
    expect(upload.isUploading).toBe(false)
    expect(refreshes).toBeGreaterThan(0)
    expect(warningCount()).toBe(0)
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
    await openPage(run)
    expect(upload.refusals).toEqual([])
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
    let warnings = 0

    const run = createUploadRun({
      send: async () => {
        throw new Error('no form')
      },
      waitForRoom: async () => {},
      warnBeforeClosing: () => {
        warnings += 1

        return () => {
          warnings -= 1
        }
      },
    })

    await expect(run.upload(filesOf(2))).rejects.toThrow('no form')
    expect(run.get().isUploading).toBe(false)
    expect(warnings).toBe(0)
  })

  test('counts on its button, and one file does without', async () => {
    const show = (totalCount: number) =>
      renderToStaticMarkup(
        <UploadAction upload={{ ...noUpload, isUploading: true, sentCount: 1, totalCount, upload: async () => {} }} />,
      )

    expect(show(90)).toContain('1 of 90')
    expect(show(1)).toContain('Uploading…')
  })
})
