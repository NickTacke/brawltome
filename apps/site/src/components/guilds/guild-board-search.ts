import type { ClanBoardOrder } from '@brawltome/contracts'
import type { FilterOption } from '../FilterSelect'
import { parsePage } from '../page-number'

export type GuildOrder = ClanBoardOrder

// most guilds have no points for last week until the weekly snapshot of 2026-12-31, last week opens the page from then on
export const defaultGuildOrder: GuildOrder = 'allTime'

export const guildOrders: ReadonlyArray<FilterOption<GuildOrder>> = [
  { value: 'thisWeek', label: 'This week' },
  { value: 'lastWeek', label: 'Last week' },
  { value: 'allTime', label: 'All-time' },
  { value: 'xp', label: 'XP' },
  { value: 'averageElo', label: 'Avg. Elo' },
]

// checked against the contract in the tests, whose schemas stay out of the browser bundle
export const lastGuildBoardPage = 10_000

export const guildBoardPageSize = 30

// the page with the guild at a position, which counts the rows of the whole board from 1
export function guildBoardPageOf(position: number): number {
  return Math.ceil(position / guildBoardPageSize)
}

// found is the id of a guild that was searched for
export type GuildBoardSearch = { by?: GuildOrder; page?: number; found?: number }

export function parseGuildOrder(value: unknown): GuildOrder {
  return guildOrders.find((order) => order.value === value)?.value ?? defaultGuildOrder
}

function parseGuildId(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

// defaults stay out of the address
export function parseGuildBoardSearch(search: Record<string, unknown>): GuildBoardSearch {
  const order = parseGuildOrder(search.by)

  return {
    by: order === defaultGuildOrder ? undefined : order,
    page: parsePage(search.page, lastGuildBoardPage),
    found: parseGuildId(search.found),
  }
}
