// the first checks come often, and the rest a sixth as often for as long as the page is open
const quickChecks = 30
const slowEvery = 6

export function checkInMs(checksDone: number, everyMs: number): number {
  return checksDone < quickChecks ? everyMs : everyMs * slowEvery
}

// calls check when the wait is over and the tab is shown, which a tab in the background is not: it checks when it is
// looked at again
function whenShownAfter(waitMs: number, check: () => void): () => void {
  let isDue = false

  const onVisibilityChange = () => {
    if (isDue && document.visibilityState === 'visible') {
      isDue = false
      check()
    }
  }

  const timer = setTimeout(() => {
    isDue = true
    onVisibilityChange()
  }, waitMs)

  document.addEventListener('visibilitychange', onVisibilityChange)

  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}

type RepeatedCheck = {
  everyMs: number
  // what is checked, for the log
  name: string
  // true ends the checks. the signal says they were stopped while this one ran, so its answer is of no use any more
  check: (signal: AbortSignal) => Promise<boolean>
}

// a check that fails just counts as one. returns what stops them
export function repeatCheck({ everyMs, name, check }: RepeatedCheck): () => void {
  const controller = new AbortController()
  let checksDone = 0
  let stopWaiting = waitForNext()

  function waitForNext(): () => void {
    return whenShownAfter(checkInMs(checksDone, everyMs), () => void runCheck())
  }

  // never rejects
  async function runCheck() {
    checksDone++

    const isOver = await check(controller.signal).catch((error: unknown) => {
      console.error(`${name}:`, error)

      return false
    })

    if (!isOver && !controller.signal.aborted) {
      stopWaiting = waitForNext()
    }
  }

  return () => {
    controller.abort()
    stopWaiting()
  }
}
