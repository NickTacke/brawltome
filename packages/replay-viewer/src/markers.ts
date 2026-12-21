// a moment the page marks on the track, such as a key moment, a chapter or a comment
export type ReplayMarker = {
  // the page's own name for it, handed back when it is picked
  id: string
  step: number
  // the tick's colour; the accent colour when left out
  color?: string
  // shown with the time when the pointer rests on it
  label?: string
}

// a press this close to a marker, in CSS pixels, picks the marker
const pickRadiusPx = 6

// sortMarkers puts the markers in match order, so the next and previous ones are found in one pass
export function sortMarkers(markers: readonly ReplayMarker[]): ReplayMarker[] {
  return [...markers].sort((left, right) => left.step - right.step)
}

// the first marker after the shown step, or undefined when none is left
export function nextMarker(markers: readonly ReplayMarker[], step: number): ReplayMarker | undefined {
  return markers.find((marker) => marker.step > step + 0.5)
}

// the last marker before the shown step: standing on a marker, the one before it
export function previousMarker(markers: readonly ReplayMarker[], step: number): ReplayMarker | undefined {
  const before = markers.filter((marker) => marker.step < step - 0.5)

  return before.at(-1)
}

// markerAt is the marker nearest a point on the track, when it is close enough to pick. positions are in CSS pixels
// from the track's left edge
export function markerAt(
  markers: readonly ReplayMarker[],
  pointerPx: number,
  pxOf: (marker: ReplayMarker) => number,
): ReplayMarker | undefined {
  let nearest: ReplayMarker | undefined
  let nearestPx = pickRadiusPx

  for (const marker of markers) {
    const distancePx = Math.abs(pxOf(marker) - pointerPx)

    if (distancePx <= nearestPx) {
      nearest = marker
      nearestPx = distancePx
    }
  }

  return nearest
}
