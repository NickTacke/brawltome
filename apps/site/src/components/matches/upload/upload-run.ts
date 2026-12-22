import type { ReadyMatch } from '../matches-model'
import type { Refusal, SendResult } from './send-replays'
import { sendReplays } from './send-replays'

export type UploadState = {
  isUploading: boolean
  // how many files of the running upload are dealt with, and how many it has
  sentCount: number
  totalCount: number
  // why nothing more was sent
  message: string | null
  // the files of the last upload the api didn't take
  refusals: Refusal[]
  // the files of the last upload that were a match already
  known: ReadyMatch[]
  // goes up whenever the api may have something new to show
  newsCount: number
}

export type UploadRun = {
  get: () => UploadState
  subscribe: (listener: () => void) => () => void
  upload: (files: File[]) => Promise<void>
  // forgets how the last upload went. a running one goes on
  clear: () => void
}

type UploadRunDeps = Pick<Parameters<typeof sendReplays>[1], 'send' | 'waitForRoom'> & {
  // what isn't sent yet is lost with the tab. returns what takes the warning away
  warnBeforeClosing: () => () => void
}

export const noUpload: UploadState = {
  isUploading: false,
  sentCount: 0,
  totalCount: 0,
  message: null,
  refusals: [],
  known: [],
  newsCount: 0,
}

function stopTextOf({ stoppedBy, unsentCount }: SendResult): string | null {
  if (stoppedBy === null) {
    return null
  }

  if (stoppedBy === 'notVerified') {
    return 'Link your account with Steam first.'
  }

  return unsentCount === 1 ? 'The upload didn’t go through.' : `${unsentCount} replays didn’t go through.`
}

// kept outside the page, so an upload goes on while the visitor looks at other pages and is still there when they
// come back
export function createUploadRun({ send, waitForRoom, warnBeforeClosing }: UploadRunDeps): UploadRun {
  const listeners = new Set<() => void>()
  let state = noUpload

  function change(next: Partial<UploadState>) {
    state = { ...state, ...next }

    for (const listener of listeners) {
      listener()
    }
  }

  function clear() {
    if (!state.isUploading) {
      change(noUpload)
    }
  }

  async function upload(files: File[]) {
    if (state.isUploading) {
      return
    }

    const replays = files.filter((file) => file.name.endsWith('.replay'))

    clear()

    if (replays.length === 0) {
      change({ message: 'Only .replay files can be uploaded.' })

      return
    }

    const stopWarning = warnBeforeClosing()

    change({ isUploading: true, totalCount: replays.length })

    const onSent = (sentCount: number) => change({ sentCount, newsCount: state.newsCount + 1 })

    const result = await sendReplays(replays, { send, waitForRoom, onSent }).finally(() => {
      stopWarning()
      change({ isUploading: false })
    })

    change({
      message: stopTextOf(result),
      refusals: result.refusals,
      known: result.known,
      newsCount: state.newsCount + 1,
    })
  }

  return {
    get: () => state,
    subscribe: (listener) => {
      listeners.add(listener)

      return () => listeners.delete(listener)
    },
    upload,
    clear,
  }
}
