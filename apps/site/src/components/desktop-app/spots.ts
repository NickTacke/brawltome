// the nine places the app can put its cards, by the screen's thirds, named as the app's window names them
export const spotRows = [
  [
    { key: 'topLeft', label: 'Top left' },
    { key: 'topCenter', label: 'Top centre' },
    { key: 'topRight', label: 'Top right' },
  ],
  [
    { key: 'middleLeft', label: 'Middle left' },
    { key: 'center', label: 'Centre' },
    { key: 'middleRight', label: 'Middle right' },
  ],
  [
    { key: 'bottomLeft', label: 'Bottom left' },
    { key: 'bottomCenter', label: 'Bottom centre' },
    { key: 'bottomRight', label: 'Bottom right' },
  ],
] as const

export const spots = spotRows.flat()

export type Spot = (typeof spots)[number]['key']

// where the app puts them until the player picks another
export const defaultSpot: Spot = 'middleRight'

export function spotLabel(spot: Spot): string {
  return spots.find(({ key }) => key === spot)?.label ?? ''
}

// a spot's third of the screen, counted from the top and from the left
export function thirdsOf(spot: Spot): { row: number; column: number } {
  const row = spotRows.findIndex((places) => places.some(({ key }) => key === spot))
  const column = spotRows[row]?.findIndex(({ key }) => key === spot) ?? 0

  return { row, column }
}
