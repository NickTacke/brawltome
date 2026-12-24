import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import type { ObjectStore } from '../domain/object-store'
import { replaysModule } from '../index'

// the client tables point at the keys, so a test database needs both, in this order
export const replaysTestModules = [...apiKeysTestModules, replaysModule] as const

// keys() comes back sorted
export function createMemoryObjectStore(): ObjectStore & { keys(): string[] } {
  const objects = new Map<string, Uint8Array>()

  return {
    async put(key, body) {
      objects.set(key, body.slice())
    },

    async get(key) {
      return objects.get(key)?.slice() ?? null
    },

    async delete(key) {
      objects.delete(key)
    },

    keys() {
      return [...objects.keys()].sort()
    },
  }
}
