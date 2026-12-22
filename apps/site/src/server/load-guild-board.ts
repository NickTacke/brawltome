import type { ClanBoardContract, ClanBoardFindContract, ClanBoardOrder } from '@brawltome/contracts'
import { clanBoardFindSchema, clanBoardSchema } from '@brawltome/contracts'
import { readApi } from './api'
import { readOptional } from './optional-read'
import { logFailure } from './telemetry'

export type GuildBoardPage = ClanBoardContract
export type GuildEntry = ClanBoardContract['entries'][number]
export type FoundGuild = ClanBoardFindContract[number]

// a short limit, the visitor is waiting with the field open
const findTimeoutMs = 5_000

// null on a failed read, so the page still shows its controls
export function loadGuildBoard(order: ClanBoardOrder, page: number): Promise<GuildBoardPage | null> {
  const path = `/clans/board?order=${order}&page=${page}`

  return readOptional(() => readApi(path, clanBoardSchema, `load guild board page ${page} by ${order}`), null)
}

export async function loadGuildFind(order: ClanBoardOrder, text: string): Promise<FoundGuild[]> {
  const path = `/clans/board/find?order=${order}&text=${encodeURIComponent(text)}`

  try {
    return await readApi(path, clanBoardFindSchema, 'find on guild board', { timeoutMs: findTimeoutMs })
  } catch (error) {
    // the message reaches the browser, so the detail only goes to the server log
    logFailure('site.guild_find.load_failed', error)

    throw new Error('guild find failed')
  }
}
