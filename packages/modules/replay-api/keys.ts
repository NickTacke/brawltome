import { createHash, randomInt } from 'node:crypto'

// a client's key is bt_ and 32 base62 characters, about 190 random bits. only its hash is stored, and its first 8
// characters, to tell keys apart in logs

export type ApiKey = string & { readonly brand: 'ApiKey' }

const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const randomLength = 32
const keyPattern = /^bt_[0-9A-Za-z]{32}$/

export function generateApiKey(): ApiKey {
  let key = 'bt_'

  for (let index = 0; index < randomLength; index++) {
    key += alphabet[randomInt(alphabet.length)]
  }

  if (!isApiKey(key)) {
    throw new Error('generate replay-api key: the new key does not have the shape of a key')
  }

  return key
}

/** The key when the value has a key's shape, so a request with junk never reaches the database. */
export function parseApiKey(value: string | undefined): ApiKey | null {
  if (value === undefined || !isApiKey(value)) {
    return null
  }

  return value
}

function isApiKey(value: string): value is ApiKey {
  return keyPattern.test(value)
}

export function hashApiKey(key: ApiKey): string {
  return createHash('sha256').update(key).digest('hex')
}

export function keyPrefixOf(key: ApiKey): string {
  return key.slice(0, 8)
}
