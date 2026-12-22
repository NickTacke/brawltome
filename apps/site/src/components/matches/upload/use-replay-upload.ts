import { useEffect, useRef, useSyncExternalStore } from 'react'
import { uploadReplays } from '../../../server/replays'
import { writeReplayForm } from './replay-form'
import type { UploadRun, UploadState } from './upload-run'
import { createUploadRun, noUpload } from './upload-run'

export type ReplayUpload = UploadState & Pick<UploadRun, 'upload'>

const waitForRoomMs = 5000

function send(files: File[]) {
  return uploadReplays({ data: writeReplayForm(files) }).catch(() => ({ kind: 'failed' }) as const)
}

function waitForRoom(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, waitForRoomMs)
  })
}

function askFirst(event: BeforeUnloadEvent): void {
  event.preventDefault()
}

function warnBeforeClosing(): () => void {
  window.addEventListener('beforeunload', askFirst)

  return () => window.removeEventListener('beforeunload', askFirst)
}

// the tab's one upload. only an event in the browser starts it, so the server never has one to share between visitors
const tabUpload = createUploadRun({ send, waitForRoom, warnBeforeClosing })

// refreshes the page to show what the api took
export function useReplayUpload(refresh: () => Promise<void>, run: UploadRun = tabUpload): ReplayUpload {
  const state = useSyncExternalStore(run.subscribe, run.get, () => noUpload)
  const { newsCount } = state

  useEffect(() => {
    if (newsCount > 0) {
      void refresh()
    }
  }, [newsCount, refresh])

  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)

  // how an upload went was read once the visitor leaves. react's strict mode also leaves, and comes straight back
  useEffect(() => {
    clearTimeout(leaving.current)

    return () => {
      leaving.current = setTimeout(run.clear)
    }
  }, [run])

  return { ...state, upload: run.upload }
}
