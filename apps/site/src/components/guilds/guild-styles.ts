import type { CSSProperties } from 'react'
import type { GuildOrder } from './guild-board-search'

export const topGuildTier = 5

// the game shows the name of a guild of the top tier in purple
export function guildNameColour(tier: number): string {
  return tier === topGuildTier ? 'text-[#b98aff]' : 'text-strong'
}

// one width for every row of an order, so all bars share a scale
const phoneNumberWidths: Record<GuildOrder, string> = {
  lastWeek: '4.75rem',
  averageElo: '3.25rem',
  allTime: '6.75rem',
  xp: '6.75rem',
}

export function guildColumns(order: GuildOrder): CSSProperties {
  const columns = {
    '--phone': `3.5rem minmax(0,1fr) ${phoneNumberWidths[order]}`,
    '--tablet': '6rem minmax(0,11fr) 7rem 4.5rem minmax(0,8fr)',
    '--laptop': '6rem minmax(0,11fr) 7rem 4.5rem minmax(0,10fr) 5.5rem',
    '--desktop': '6rem minmax(0,10fr) 7rem 4.5rem 11rem minmax(0,9fr) 5.5rem',
    '--wide': '6.5rem minmax(0,10fr) 7.5rem 6.5rem 6rem minmax(0,10fr) minmax(0,11fr) 6rem',
  }

  return columns as CSSProperties
}

export const guildColumnsStyle =
  'grid items-center gap-x-4 px-3 grid-cols-(--phone) max-md:gap-x-3 md:grid-cols-(--tablet) lg:grid-cols-(--laptop) xl:grid-cols-(--desktop) 2xl:grid-cols-(--wide)'

export const ranksColumnStyle = 'pl-2 max-md:hidden'
export const topPlayerColumnStyle = 'pl-4 max-xl:hidden 2xl:pl-8'
