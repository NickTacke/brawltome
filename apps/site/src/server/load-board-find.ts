import type { LeaderboardFindOutput } from '@brawltome/contracts'
import { leaderboardFindOutputSchema } from '@brawltome/contracts'
import type { BoardMode, BoardRegion } from '../components/home/home-filters'
import { readApi } from './api'
import { logFailure } from './telemetry'

export type BoardFindQuery = { mode: BoardMode; region: BoardRegion; text: string }
export type FoundRow = LeaderboardFindOutput[number]

// a short limit, the visitor is waiting with the field open
const findTimeoutMs = 5_000

export async function loadBoardFind({ mode, region, text }: BoardFindQuery): Promise<FoundRow[]> {
  const path = `/leaderboards/${mode}/${region}/find?text=${encodeURIComponent(text)}`

  try {
    return await readApi(path, leaderboardFindOutputSchema, 'find on board', { timeoutMs: findTimeoutMs })
  } catch (error) {
    // the message reaches the browser, so the detail only goes to the server log
    logFailure('site.board_find.load_failed', error)

    throw new Error('board find failed')
  }
}
