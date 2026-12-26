import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { parseMode, parseRegion } from '../components/home/home-filters'
import { parseLegend } from '../components/leaderboard/leaderboard-search'
import { loadBoardFind } from './load-board-find'

const textLimits = z.string().trim().min(1).max(100)

type FindRequest = { mode: string; region: string; legend?: string; text: string }

export const findOnBoard = createServerFn({ method: 'GET' })
  .validator(({ mode, region, legend, text }: FindRequest) => ({
    mode: parseMode(mode),
    region: parseRegion(region) ?? 'all',
    legend: parseLegend(legend, parseMode(mode)),
    text: textLimits.parse(text),
  }))
  .handler(({ data }) => loadBoardFind(data))

export type { FoundRow } from './load-board-find'
