// a moment the page marks on the track, such as a key moment, a chapter or a comment
export type ReplayMarker = {
  // the page's own name for it, handed back when it is picked; one per marker
  id: string
  step: number
  // the tick's colour; the accent colour when left out
  color?: string
  // shown with the time when the pointer rests on it
  label?: string
}

// a press this close to a marker, in CSS pixels, picks the marker
export const PICK_RADIUS_PX = 6

type StepRange = { startStep: number; endStep: number }

// markersIn keeps the markers inside the match, in match order, so the next and previous ones are found in one pass
// and none sits where the track can't show it
export function markersIn(range: StepRange, markers: readonly ReplayMarker[]): ReplayMarker[] {
  const inside = markers.filter(
    (marker) => Number.isFinite(marker.step) && marker.step >= range.startStep && marker.step <= range.endStep,
  )

  return inside.sort((left, right) => left.step - right.step)
}

// the first marker after the shown step, or undefined when none is left
export function nextMarker(markers: readonly ReplayMarker[], step: number): ReplayMarker | undefined {
  return markers.find((marker) => marker.step > step + 0.5)
}

// the marker being watched: the last one reached. within watchingSteps of landing on it, the one before it, so
// pressing previous while playing keeps going back
export function previousMarker(
  markers: readonly ReplayMarker[],
  step: number,
  watchingSteps: number,
): ReplayMarker | undefined {
  const reached = markers.filter((marker) => marker.step <= step + 0.5)
  const watched = reached.at(-1)

  if (!watched) {
    return undefined
  }

  const hasJustLanded = step - watched.step <= watchingSteps
  const before = reached.filter((marker) => marker.step < watched.step)

  return hasJustLanded ? before.at(-1) : watched
}

// markerAt is the marker nearest a point on the track, when it is close enough to pick; of two as near, the earlier,
// as N would reach it first. positions are in CSS pixels from the track's left edge
export function markerAt(
  markers: readonly ReplayMarker[],
  pointerPx: number,
  pxOf: (marker: ReplayMarker) => number,
): ReplayMarker | undefined {
  let nearest: ReplayMarker | undefined
  let nearestPx = Number.POSITIVE_INFINITY

  for (const marker of markers) {
    const distancePx = Math.abs(pxOf(marker) - pointerPx)

    if (distancePx <= PICK_RADIUS_PX && distancePx < nearestPx) {
      nearest = marker
      nearestPx = distancePx
    }
  }

  return nearest
}
