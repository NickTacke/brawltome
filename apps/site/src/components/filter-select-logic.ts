// half of the 1rem the panel's max height leaves free, see FilterSelect
const viewportMarginRem = 0.5
// the space between the trigger and the panel, mt-1 on the panel
const panelGapRem = 0.25
// a scrolling panel lower than this shows too little to choose from
const lowestScrollPanelRem = 12

// when the panel can't fit, its start edge wins so the first options stay reachable
export function viewportShiftPx(
  startPx: number,
  endPx: number,
  viewportSizePx: number,
  rootFontSizePx: number,
): number {
  const viewportMarginPx = viewportMarginRem * rootFontSizePx
  const shiftToStartPx = viewportMarginPx - startPx

  if (shiftToStartPx > 0) {
    return shiftToStartPx
  }

  const overflowEndPx = endPx - (viewportSizePx - viewportMarginPx)

  if (overflowEndPx <= 0) {
    return 0
  }

  return Math.max(-overflowEndPx, shiftToStartPx)
}

type PanelPlacement = {
  panelTopPx: number
  panelBottomPx: number
  triggerTopPx: number
  viewportHeightPx: number
  rootFontSizePx: number
}

// without a maxHeightPx the panel keeps its own height
type PanelPosition = { shiftPx: number; maxHeightPx?: number }

// flips, then scrolls, and only shifts when there is no room for either. a shifted panel can land under the cursor and
// take the click meant for the trigger
export function verticalPanelPosition({
  panelTopPx,
  panelBottomPx,
  triggerTopPx,
  viewportHeightPx,
  rootFontSizePx,
}: PanelPlacement): PanelPosition {
  const viewportMarginPx = viewportMarginRem * rootFontSizePx
  const panelHeightPx = panelBottomPx - panelTopPx
  const roomBelowPx = viewportHeightPx - viewportMarginPx - panelTopPx
  const flippedBottomPx = triggerTopPx - panelGapRem * rootFontSizePx
  const roomAbovePx = flippedBottomPx - viewportMarginPx
  const shiftPx = viewportShiftPx(panelTopPx, panelBottomPx, viewportHeightPx, rootFontSizePx)

  if (panelHeightPx <= roomBelowPx) {
    return { shiftPx }
  }

  if (panelHeightPx <= roomAbovePx) {
    return { shiftPx: flippedBottomPx - panelBottomPx }
  }

  if (Math.max(roomBelowPx, roomAbovePx) < lowestScrollPanelRem * rootFontSizePx) {
    return { shiftPx }
  }

  if (roomBelowPx >= roomAbovePx) {
    return { shiftPx: 0, maxHeightPx: roomBelowPx }
  }

  return { shiftPx: viewportMarginPx - panelTopPx, maxHeightPx: roomAbovePx }
}

function wrapDown(currentIndex: number, optionCount: number, columns: number): number {
  const below = currentIndex + columns

  return below < optionCount ? below : currentIndex % columns
}

function wrapUp(currentIndex: number, optionCount: number, columns: number): number {
  const above = currentIndex - columns

  if (above >= 0) {
    return above
  }

  const column = Math.max(currentIndex, 0) % columns
  const lowestInColumn = Math.floor((optionCount - 1) / columns) * columns + column

  return lowestInColumn < optionCount ? lowestInColumn : Math.max(lowestInColumn - columns, column)
}

export function nextOptionIndex(
  key: string,
  currentIndex: number,
  optionCount: number,
  columns: number,
): number | null {
  if (key === 'Home') {
    return 0
  }

  if (key === 'End') {
    return optionCount - 1
  }

  if (key === 'ArrowDown') {
    return wrapDown(currentIndex, optionCount, columns)
  }

  if (key === 'ArrowUp') {
    return wrapUp(currentIndex, optionCount, columns)
  }

  if (columns === 1) {
    return null
  }

  if (key === 'ArrowRight') {
    return (currentIndex + 1) % optionCount
  }

  if (key === 'ArrowLeft') {
    return (currentIndex - 1 + optionCount) % optionCount
  }

  return null
}
