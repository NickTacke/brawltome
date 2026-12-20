'use client'

import { useEffect } from 'react'
import { track } from '@/lib/analytics/browser'

// polling timeouts already count as refresh.state 'timed_out', so only definitive dead ends land here
type DeadEndKind = '404'

export function trackDeadEndOnce(kind: DeadEndKind, trackFn: typeof track): void {
  trackFn({ name: 'deadend', kind })
}

export function TrackDeadEnd({ kind }: { kind: DeadEndKind }) {
  useEffect(() => {
    trackDeadEndOnce(kind, track)
  }, [kind])

  return null
}
