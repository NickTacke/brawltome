import type { Timeline } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'
import type { Knockout } from '../knockouts'
import { nextKnockoutStep, previousKnockoutStep } from '../knockouts'
import type { ReplayMarker } from '../markers'
import { nextMarker, previousMarker, WATCHING_MS } from '../markers'
import type { Playback } from './use-playback'

// what the two buttons after play, and N and P, go to
export type Skip = {
  previousLabel: string
  nextLabel: string
  hasPrevious: boolean
  hasNext: boolean
  onSkip: (direction: -1 | 1) => void
}

type Skipped = {
  playback: Playback
  timeline: Timeline
  knockouts: Knockout[]
  markers: ReplayMarker[]
  onMarkerSelect: ((id: string) => void) | undefined
}

function markerSkip({ playback, timeline, markers, onMarkerSelect }: Skipped): Skip {
  const next = nextMarker(markers, playback.step)
  const previous = previousMarker(markers, playback.step, WATCHING_MS / stepMsOf(timeline))

  return {
    previousLabel: 'Previous marker',
    nextLabel: 'Next marker',
    hasPrevious: previous !== undefined,
    hasNext: next !== undefined,
    onSkip: (direction) => {
      const marker = direction === 1 ? next : previous

      if (marker) {
        playback.seek(marker.step)
        onMarkerSelect?.(marker.id)
      }
    },
  }
}

function knockoutSkip({ playback, timeline, knockouts }: Skipped): Skip {
  const next = nextKnockoutStep(timeline, knockouts, playback.step)
  const previous = previousKnockoutStep(timeline, knockouts, playback.step)

  return {
    previousLabel: 'Previous KO',
    nextLabel: 'Next KO',
    hasPrevious: previous !== undefined,
    hasNext: next !== undefined,
    onSkip: (direction) => {
      const step = direction === 1 ? next : previous

      if (step !== undefined) {
        playback.seek(step)
      }
    },
  }
}

// the page's markers when it gives any, else the KOs
export function ownSkip(skipped: Skipped): Skip {
  return skipped.markers.length > 0 ? markerSkip(skipped) : knockoutSkip(skipped)
}
