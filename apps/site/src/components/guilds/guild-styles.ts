import type { CSSProperties } from 'react'
import type { GuildOrder } from './guild-board-search'

const topGuildTier = 5

// the colours the game gives guild names, the darker ones lightened until they read well on the page
const tierColours: Readonly<Record<number, string>> = {
  1: 'text-[#70c9d3]',
  2: 'text-[#d7ffff]',
  3: 'text-[#8fe88a]',
  4: 'text-[#5c9dff]',
  5: 'text-[#b98aff]',
}

export function guildNameColour(tier: number | undefined): string {
  return tierColours[tier ?? 0] ?? 'text-strong'
}

type RankedGuild = { tier?: number; weekRank?: number | null }

// the game gives a rank its wreath only for the top tier, and only up to three digits
export function rankInWreath({ tier, weekRank }: RankedGuild): number | null {
  if (tier !== topGuildTier || !weekRank || weekRank >= 1_000) {
    return null
  }

  return weekRank
}

// one width for every row of an order, so all bars share a scale
const phoneNumberWidths: Record<GuildOrder, string> = {
  thisWeek: '4.75rem',
  lastWeek: '4.75rem',
  averageElo: '3.25rem',
  allTime: '7.25rem',
  xp: '7.25rem',
}

export function guildColumns(order: GuildOrder): CSSProperties {
  return {
    '--phone': `3.5rem minmax(0,1fr) ${phoneNumberWidths[order]}`,
    '--tablet': '6rem minmax(0,11fr) 7.25rem 4.5rem minmax(0,8fr)',
    '--laptop': '6rem minmax(0,11fr) 7.25rem 4.5rem minmax(0,10fr) 5.5rem',
    '--desktop': '6rem minmax(0,10fr) 7.25rem 4.5rem 11rem minmax(0,9fr) 5.5rem',
    '--wide': '6.5rem minmax(0,10fr) 7.5rem 6.5rem 6rem minmax(0,10fr) minmax(0,11fr) 6rem',
  }
}

export const guildColumnsStyle =
  'grid items-center gap-x-4 px-3 grid-cols-(--phone) max-md:gap-x-3 md:grid-cols-(--tablet) lg:grid-cols-(--laptop) xl:grid-cols-(--desktop) 2xl:grid-cols-(--wide)'

export const ranksColumnStyle = 'pl-2 max-md:hidden'
export const topPlayerColumnStyle = 'pl-4 max-xl:hidden 2xl:pl-8'
