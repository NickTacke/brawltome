import { aboveRowLinkStyle } from '../../table-styles'

type PlaceMoveProps = {
  placesClimbed: number
  title: string
  // of the arrow, the number beside it stays quiet
  colourStyle: string
}

export function PlaceMove({ placesClimbed, title, colourStyle }: PlaceMoveProps) {
  if (placesClimbed === 0) {
    return null
  }

  return (
    <span
      title={title}
      className={`flex items-center gap-1 numeric text-xs font-medium text-soft ${aboveRowLinkStyle}`}
    >
      <svg
        viewBox="0 0 8 6"
        className={`h-1.5 w-2 shrink-0 ${placesClimbed > 0 ? '' : 'rotate-180'} ${colourStyle}`}
        aria-hidden="true"
      >
        <path d="M4 0.4 7.6 5.6H0.4Z" fill="currentColor" />
      </svg>
      <span className="sr-only">{placesClimbed > 0 ? 'up' : 'down'}</span>
      {Math.abs(placesClimbed)}
    </span>
  )
}
