import type { ComboSummary } from '@brawltome/game-player'
import { loadCombos } from '@brawltome/game-player'
import { cachedRead } from './cached-read'

export type LearnPageData = {
  // where the browser gets the game from
  gameUrl: string
  combos: ComboSummary[]
}

// a patch has its own address, so the list only changes when a combo is added
const cacheTimes = { freshMs: 10 * 60_000, retryMs: 10_000 }

// page views wait on this, so a silent address may not take long
const defaultTimeoutMs = 3000

// null without an address for the game, or while its files can't be reached
export function createLearnLoader(
  gameUrl: string | undefined,
  timeoutMs = defaultTimeoutMs,
): () => Promise<LearnPageData | null> {
  if (!gameUrl) {
    return () => Promise.resolve(null)
  }

  const loadList = cachedRead(() => loadCombos(gameUrl, AbortSignal.timeout(timeoutMs)), cacheTimes)

  return async () => {
    const combos = await loadList()

    return combos && { gameUrl, combos }
  }
}

export const loadLearn = createLearnLoader(process.env.GAME_FILES_URL)
