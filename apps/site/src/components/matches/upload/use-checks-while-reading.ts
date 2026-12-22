import type { MyReplayContract } from '@brawltome/contracts'
import { useEffect } from 'react'
import { isUnfinished } from '../matches-model'
import { nextCheckMs } from './check-times'

// while uploads are being read the page looks again on its own, less often the longer nothing changes, and not at all
// in a tab nobody sees. the next upload that starts or ends, and coming back to the tab, start it over
export function useChecksWhileReading(replays: MyReplayContract[], refresh: () => Promise<void>): void {
  const reading = replays
    .filter(isUnfinished)
    .map((replay) => `${replay.uploadId} ${replay.status}`)
    .join(' ')

  useEffect(() => {
    if (reading === '') {
      return
    }

    let startedAt = Date.now()
    let timer: ReturnType<typeof setTimeout> | undefined
    let isOver = false

    function planCheck() {
      const waitMs = nextCheckMs(Date.now() - startedAt)

      clearTimeout(timer)

      if (!isOver && !document.hidden && waitMs !== null) {
        timer = setTimeout(() => void check(), waitMs)
      }
    }

    async function check() {
      await refresh()
      planCheck()
    }

    function onVisibilityChange() {
      clearTimeout(timer)

      if (!document.hidden) {
        startedAt = Date.now()
        void check()
      }
    }

    planCheck()
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      isOver = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [reading, refresh])
}
