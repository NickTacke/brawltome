import type { ReplayCalls } from './replay-calls'
import { createReplayCalls } from './replay-calls'
import type { FetchFunction } from './request'
import { createRequestJson } from './request'

export const DEFAULT_BASE_URL = 'https://api.brawltome.app/v1'

export type ClientOptions = {
  /** your replay-api key, `bt_` and 32 letters or digits; keep it on your server */
  key: string
  /** `https://api.brawltome.app/v1` when left out */
  baseUrl?: string
  fetch?: FetchFunction
}

export type BrawltomeClient = ReplayCalls

export function createClient(options: ClientOptions): BrawltomeClient {
  if (!options.key) {
    throw new TypeError('createClient needs your replay-api key as `key`')
  }

  const requestJson = createRequestJson({ ...options, baseUrl: options.baseUrl ?? DEFAULT_BASE_URL })

  return createReplayCalls(requestJson)
}
