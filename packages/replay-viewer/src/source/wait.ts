import { useEffect, useState } from 'react'
import type { ReplaySource } from './use-replay-source'

// how long the viewer has been waiting for a replay to be read or drawn. the drawing itself takes half a minute; the
// rest is the line of matches before it, which on a busy moment runs to a quarter of an hour and more
export type Wait = 'short' | 'long' | 'very-long'

const longAfterMs = 2 * 60_000
const veryLongAfterMs = 10 * 60_000

// from the longest wait down, so the first one reached is the wait
const steps: Array<{ afterMs: number; wait: Wait }> = [
  { afterMs: veryLongAfterMs, wait: 'very-long' },
  { afterMs: longAfterMs, wait: 'long' },
]

export function waitAfter(waitedMs: number): Wait {
  return steps.find((step) => waitedMs >= step.afterMs)?.wait ?? 'short'
}

// waitingIdOf is the replay the viewer waits for, or null when it waits for none
export function waitingIdOf(source: ReplaySource): string | null {
  if (source.status !== 'answered') {
    return null
  }

  const { answer } = source

  return answer.state === 'parsing' || answer.state === 'drawing' ? answer.id : null
}

// useWait counts from the moment the viewer first waits for a replay, whoever asks for its answer
export function useWait(waitingId: string | null): Wait {
  const [reached, setReached] = useState<{ id: string; wait: Wait } | null>(null)

  useEffect(() => {
    if (waitingId === null) {
      return
    }

    const timers = steps.map(({ afterMs }) =>
      setTimeout(() => setReached({ id: waitingId, wait: waitAfter(afterMs) }), afterMs),
    )

    return () => timers.forEach(clearTimeout)
  }, [waitingId])

  return reached?.id === waitingId ? reached.wait : 'short'
}
