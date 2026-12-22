import type { CSSProperties } from 'react'

// the same places for every bracket and region, so nothing jumps when the board changes
const columnWidths = {
  '--tablet': 'var(--place) minmax(0,1fr) 4rem 4rem 5.5rem 4rem',
  '--laptop': 'var(--place) minmax(0,1fr) 7.5rem 4rem 6rem 4rem 7rem',
  '--desktop': 'var(--place) minmax(0,1fr) 7.5rem 5rem 6rem 4rem 9rem',
  '--desktop-guild': 'var(--place) minmax(0,1fr) 7.5rem 5rem 12rem 6rem 4rem 8rem',
  '--wide': 'var(--place) minmax(22rem,20fr) 7.5rem 5.5rem minmax(0,13fr) 6rem 4rem minmax(0,16fr)',
}

// a rem breakpoint for the guild, tailwind would sort one in pixels before the others
export const columnsStyle =
  'grid items-center gap-x-4 px-3 max-md:gap-x-3 grid-cols-[2.25rem_minmax(0,1fr)_auto] md:grid-cols-(--tablet) lg:grid-cols-(--laptop) xl:grid-cols-(--desktop) min-[87.5rem]:grid-cols-(--desktop-guild) 2xl:grid-cols-(--wide)'

export const guildColumnStyle = 'hidden pl-6 min-[87.5rem]:block'

// two names under each other, and the record below them on a phone
export function rowHeightStyle(playerCount: number): string {
  return playerCount > 1 ? 'h-20 md:h-14 lg:h-12' : 'h-14 md:h-12'
}

const lastThreeDigitPlace = 999

export function boardColumns(largestPlace: number): CSSProperties {
  const isWide = largestPlace > lastThreeDigitPlace
  const placeWidths = { '--place': isWide ? '5.5rem' : '4.75rem', '--place-number': isWide ? '2.5rem' : '1.75rem' }

  return { ...columnWidths, ...placeWidths }
}
