import { loadCombos } from '@brawltome/game-player'
import type { Codex } from '../components/learn/codex/codex'
import { codexSchema } from '../components/learn/codex/codex'
import { codexListUrl } from '../components/learn/game-files'
import { cachedRead } from './cached-read'

export type LearnPageData = {
  // where the browser gets the game from
  gameUrl: string
  codex: Codex
}

// a patch has its own address, so the list only changes when a string is added
const cacheTimes = { freshMs: 10 * 60_000, retryMs: 10_000 }

// page views wait on this, so a silent address may not take long
const defaultTimeoutMs = 3000

async function loadCodex(gameUrl: string, signal: AbortSignal): Promise<Codex> {
  const url = codexListUrl(gameUrl)
  const [response, combos] = await Promise.all([fetch(url, { signal }), loadCombos(gameUrl, signal)])

  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`)
  }

  const { entries, ...codex } = codexSchema.parse(await response.json())
  const trueAt = new Map(combos.map((combo) => [combo.id, combo.trueAt]))

  // one the game's files don't have can't be opened
  const known = entries.filter(({ id, isPlayable }) => !isPlayable || trueAt.has(id))

  return { ...codex, entries: known.map((entry) => ({ ...entry, trueAt: trueAt.get(entry.id) ?? [] })) }
}

// null without an address for the game, or while its files can't be reached
export function createLearnLoader(
  gameUrl: string | undefined,
  timeoutMs = defaultTimeoutMs,
): () => Promise<LearnPageData | null> {
  if (!gameUrl) {
    return () => Promise.resolve(null)
  }

  const load = cachedRead(() => loadCodex(gameUrl, AbortSignal.timeout(timeoutMs)), cacheTimes)

  return async () => {
    const codex = await load()

    return codex && { gameUrl, codex }
  }
}

export const loadLearn = createLearnLoader(process.env.GAME_FILES_URL)
