import type { MatchDetailContract } from '@brawltome/contracts'
import { loadReplay } from '@brawltome/replay-player'
import { createContext, useContext } from 'react'
import { getMatch } from '../../../server/replays'
import { drawMoment } from './draw-moment'

// tests hand the stage their own through the context, as mocking the modules would reach every other test in the run
export type StageTools = {
  loadReplay: typeof loadReplay
  drawMoment: typeof drawMoment
  readMatchArt: (matchId: string) => Promise<MatchDetailContract['art'] | null>
  artCheckEveryMs: number
}

const realTools: StageTools = {
  loadReplay,
  drawMoment,
  readMatchArt: async (matchId) => (await getMatch({ data: matchId }))?.art ?? null,
  artCheckEveryMs: 10_000,
}

export const StageToolsContext = createContext<StageTools>(realTools)

export function useStageTools(): StageTools {
  return useContext(StageToolsContext)
}
