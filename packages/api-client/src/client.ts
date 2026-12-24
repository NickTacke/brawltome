import type { GuildCalls } from './guild-calls'
import { createGuildCalls } from './guild-calls'
import type { LegendCalls } from './legend-calls'
import { createLegendCalls } from './legend-calls'
import type { PlayerCalls } from './player-calls'
import { createPlayerCalls } from './player-calls'
import type { ReplayCalls } from './replay-calls'
import { createReplayCalls } from './replay-calls'
import type { FetchFunction } from './request'
import { createRequestJson } from './request'

export const DEFAULT_BASE_URL = 'https://api.brawltome.app/v1'

export type ClientOptions = {
  /** your API key, `bt_` and 32 letters or digits; keep it on your server */
  key: string
  /** `https://api.brawltome.app/v1` when left out */
  baseUrl?: string
  fetch?: FetchFunction
}

export type BrawltomeClient = PlayerCalls & LegendCalls & GuildCalls & ReplayCalls

export function createClient(options: ClientOptions): BrawltomeClient {
  if (!options.key) {
    throw new TypeError('createClient needs your API key as `key`')
  }

  const requestJson = createRequestJson(options, options.baseUrl ?? DEFAULT_BASE_URL)

  return {
    ...createPlayerCalls(requestJson),
    ...createLegendCalls(requestJson),
    ...createGuildCalls(requestJson),
    ...createReplayCalls(requestJson),
  }
}
