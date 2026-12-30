import { createHash, randomBytes } from 'node:crypto'

// the device secret and the token are both 32 random bytes, and only their sha256 is stored

export type Secret = string & { readonly brand: 'Secret' }

const secretPattern = /^[A-Za-z0-9_-]{43}$/

export function generateSecret(): Secret {
  const secret = randomBytes(32).toString('base64url')

  if (!isSecret(secret)) {
    throw new Error('generate secret: the new secret does not have the shape of a secret')
  }

  return secret
}

// checked for a secret's shape, so a request with junk never reaches the database
export function parseSecret(value: string | null): Secret | null {
  if (value === null || !isSecret(value)) {
    return null
  }

  return value
}

function isSecret(value: string): value is Secret {
  return secretPattern.test(value)
}

export function hashSecret(secret: Secret): string {
  return createHash('sha256').update(secret).digest('hex')
}
