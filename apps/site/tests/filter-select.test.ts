import { describe, expect, test } from 'bun:test'
import { nextOptionIndex, verticalPanelPosition, viewportShiftPx } from '../src/components/filter-select-logic'

describe('viewportShiftPx', () => {
  test('leaves a panel that already fits', () => {
    expect(viewportShiftPx(20, 200, 400, 16)).toBe(0)
  })

  test('moves a panel off the start edge, keeping the margin', () => {
    expect(viewportShiftPx(-30, 100, 400, 16)).toBe(38)
  })

  test('moves a panel off the end edge, keeping the margin', () => {
    expect(viewportShiftPx(300, 420, 400, 16)).toBe(-28)
  })

  test('keeps the start edge visible when the panel is too big to fit', () => {
    expect(viewportShiftPx(20, 500, 400, 16)).toBe(-12)
  })

  test('keeps a margin that grows with the root font size', () => {
    expect(viewportShiftPx(-30, 100, 400, 24)).toBe(42)
  })
})

describe('nextOptionIndex in a list', () => {
  test('steps down and up', () => {
    expect(nextOptionIndex('ArrowDown', 1, 4, 1)).toBe(2)
    expect(nextOptionIndex('ArrowUp', 1, 4, 1)).toBe(0)
  })

  test('wraps at both ends', () => {
    expect(nextOptionIndex('ArrowDown', 3, 4, 1)).toBe(0)
    expect(nextOptionIndex('ArrowUp', 0, 4, 1)).toBe(3)
  })

  test('jumps to the ends with home and end', () => {
    expect(nextOptionIndex('Home', 2, 4, 1)).toBe(0)
    expect(nextOptionIndex('End', 1, 4, 1)).toBe(3)
  })

  test('ignores sideways arrows and other keys', () => {
    expect(nextOptionIndex('ArrowLeft', 1, 4, 1)).toBeNull()
    expect(nextOptionIndex('ArrowRight', 1, 4, 1)).toBeNull()
    expect(nextOptionIndex('a', 1, 4, 1)).toBeNull()
  })
})

describe('nextOptionIndex in a grid', () => {
  test('moves sideways within the options', () => {
    expect(nextOptionIndex('ArrowRight', 4, 10, 5)).toBe(5)
    expect(nextOptionIndex('ArrowLeft', 5, 10, 5)).toBe(4)
  })

  test('moves between rows by the column count', () => {
    expect(nextOptionIndex('ArrowDown', 2, 10, 5)).toBe(7)
    expect(nextOptionIndex('ArrowUp', 7, 10, 5)).toBe(2)
  })

  test('wraps a column past the last row', () => {
    expect(nextOptionIndex('ArrowDown', 7, 10, 5)).toBe(2)
    expect(nextOptionIndex('ArrowUp', 2, 10, 5)).toBe(7)
  })
})

describe('nextOptionIndex in a part-filled grid', () => {
  test('keeps the column when wrapping down', () => {
    expect(nextOptionIndex('ArrowDown', 3, 7, 5)).toBe(3)
    expect(nextOptionIndex('ArrowDown', 5, 7, 5)).toBe(0)
  })

  test('goes to the lowest option in the column when wrapping up', () => {
    expect(nextOptionIndex('ArrowUp', 0, 7, 5)).toBe(5)
    expect(nextOptionIndex('ArrowUp', 3, 7, 5)).toBe(3)
  })

  test('stays valid with fewer options than columns', () => {
    expect(nextOptionIndex('ArrowUp', 0, 3, 5)).toBe(0)
    expect(nextOptionIndex('ArrowDown', 2, 3, 5)).toBe(2)
  })
})

describe('verticalPanelPosition', () => {
  const trigger = { triggerTopPx: 352, rootFontSizePx: 16 }

  test('leaves a panel that fits below', () => {
    const placement = { panelTopPx: 100, panelBottomPx: 300, triggerTopPx: 60, viewportHeightPx: 800 }

    expect(verticalPanelPosition({ ...placement, rootFontSizePx: 16 })).toEqual({ shiftPx: 0 })
  })

  test('flips above the trigger when it only fits there', () => {
    const placement = { panelTopPx: 392, panelBottomPx: 650, viewportHeightPx: 600 }

    expect(verticalPanelPosition({ ...placement, ...trigger })).toEqual({ shiftPx: -302 })
  })

  test('keeps the gap to the trigger in step with the root font size when it flips', () => {
    const placement = { panelTopPx: 394, panelBottomPx: 652, viewportHeightPx: 600, triggerTopPx: 352 }

    expect(verticalPanelPosition({ ...placement, rootFontSizePx: 24 })).toEqual({ shiftPx: -306 })
  })

  test('scrolls below the trigger when it fits neither way and there is more room there', () => {
    const phone = { panelTopPx: 245, panelBottomPx: 801, triggerTopPx: 197, viewportHeightPx: 740 }

    expect(verticalPanelPosition({ ...phone, rootFontSizePx: 16 })).toEqual({ shiftPx: 0, maxHeightPx: 487 })
  })

  test('scrolls above the trigger when there is more room there', () => {
    const placement = { panelTopPx: 392, panelBottomPx: 792, viewportHeightPx: 600 }

    expect(verticalPanelPosition({ ...placement, ...trigger })).toEqual({ shiftPx: -384, maxHeightPx: 340 })
  })

  test('shifts over the trigger when a scrolling panel would be too low', () => {
    const sidewaysPhone = { panelTopPx: 200, panelBottomPx: 500, triggerTopPx: 152, viewportHeightPx: 340 }

    expect(verticalPanelPosition({ ...sidewaysPhone, rootFontSizePx: 16 })).toEqual({ shiftPx: -168 })
  })
})
