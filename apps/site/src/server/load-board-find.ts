import type { LeaderboardFindOutput } from '@brawltome/contracts'
import { leaderboardFindOutputSchema } from '@brawltome/contracts'
import type { Dressed } from '../components/home/entry-players'
import type { BoardMode, BoardRegion } from '../components/home/home-filters'
import { readApi } from './api'
import { withLastSkins } from './last-skins'
import { readLegendBoardFind } from './load-legend-board'
import { logFailure } from './telemetry'

export type BoardFindQuery = { mode: BoardMode; region: BoardRegion; legend?: string; text: string }
export type FoundRow = Dressed<Pick<LeaderboardFindOutput[number], 'standing' | 'region' | 'rating' | 'identity'>>

// a short limit, the visitor is waiting with the field open
const findTimeoutMs = 5_000

async function readBoardFind({ mode, region, legend, text }: BoardFindQuery): Promise<FoundRow[]> {
  if (legend) {
    return readLegendBoardFind({ legend, region }, text, { timeoutMs: findTimeoutMs })
  }

  const path = `/leaderboards/${mode}/${region}/find?text=${encodeURIComponent(text)}`

  const found = await readApi(path, leaderboardFindOutputSchema, 'find on board', { timeoutMs: findTimeoutMs })

  return withLastSkins(found)
}

export async function loadBoardFind(query: BoardFindQuery): Promise<FoundRow[]> {
  try {
    return await readBoardFind(query)
  } catch (error) {
    // the message reaches the browser, so the detail only goes to the server log
    logFailure('site.board_find.load_failed', error)

    throw new Error('board find failed')
  }
}
