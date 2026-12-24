import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { GuildOrder } from '../components/guilds/guild-board-search'
import { lastGuildBoardPage, parseGuildOrder } from '../components/guilds/guild-board-search'
import { parsePage } from '../components/page-number'
import { loadGuildBoard, loadGuildFind } from './load-guild-board'

const textLimits = z.string().trim().min(1).max(100)

type BoardRequest = { order: GuildOrder; page: number }
type FindRequest = { order: GuildOrder; text: string }

export const getGuildBoard = createServerFn({ method: 'GET' })
  .validator(({ order, page }: BoardRequest) => ({
    order: parseGuildOrder(order),
    page: parsePage(page, lastGuildBoardPage) ?? 1,
  }))
  .handler(({ data }) => loadGuildBoard(data.order, data.page))

export const findGuild = createServerFn({ method: 'GET' })
  .validator(({ order, text }: FindRequest) => ({ order: parseGuildOrder(order), text: textLimits.parse(text) }))
  .handler(({ data }) => loadGuildFind(data.order, data.text))

export type { FoundGuild, GuildBoardPage, GuildStanding } from './load-guild-board'
