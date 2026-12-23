export const MAX_ACCOUNT_KEYS = 5

// how many requests a new client may send in one admission window, with all its keys together
export const DEFAULT_REQUEST_LIMIT_PER_WINDOW = 100

// someone who uses the api: an account, or a site we invited. what an area counts, it counts per client, so a second
// key brings no second allowance
export interface ApiClient {
  id: string
  // the key this request came with
  keyId: string
  requestLimitPerWindow: number
}

export type KeyAuthentication =
  | { status: 'active'; client: ApiClient }
  | { status: 'revoked' }
  // no key, a malformed one, or one never made
  | { status: 'unknown' }

export interface AccountKey {
  id: string
  name: string
  prefix: string
  createdAt: Date
  lastUsedAt: Date | null
}

export interface SiteKey {
  clientId: string
  site: string
  prefix: string
  requestLimitPerWindow: number
  isRevoked: boolean
  createdAt: Date
}

export interface SiteLimit {
  clientId: string
  requestLimitPerWindow: number
}

export class KeyRevokedError extends Error {
  constructor(keyId: string) {
    super(`Key ${keyId} was revoked`)
    this.name = 'KeyRevokedError'
  }
}

export class TooManyKeysError extends Error {
  constructor() {
    super(`An account can have at most ${MAX_ACCOUNT_KEYS} keys`)
    this.name = 'TooManyKeysError'
  }
}

export class SiteHasKeyError extends Error {
  constructor(site: string) {
    super(`make a key for ${site}: it has a live key already`)
    this.name = 'SiteHasKeyError'
  }
}
