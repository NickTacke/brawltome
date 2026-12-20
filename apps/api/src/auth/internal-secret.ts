import { timingSafeEqual } from 'node:crypto'

// constant-time comparison
export function internalSecretValid(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) {
    return false
  }

  if (provided.length !== expected.length) {
    return false
  }

  return timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
}
