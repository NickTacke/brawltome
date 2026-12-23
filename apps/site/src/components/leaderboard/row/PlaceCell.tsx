import type { ReactNode } from 'react'

const topPlaces: Record<number, string> = {
  1: 'font-bold text-gold',
  2: 'font-bold text-silver',
  3: 'font-bold text-bronze',
}

type PlaceCellProps = {
  place: number
  isFound: boolean
  // how the place changed
  children?: ReactNode
}

// places end on one line, so the moves beside them start on one
export function PlaceCell({ place, isFound, children }: PlaceCellProps) {
  const plainStyle = isFound ? 'font-bold text-strong' : 'font-medium text-soft/80'

  return (
    <div className="flex items-center gap-2.5 max-md:flex-col max-md:gap-0.5">
      <span className={`flex numeric text-base md:w-(--place-number) md:justify-end ${topPlaces[place] ?? plainStyle}`}>
        {place}
      </span>
      {children}
    </div>
  )
}
