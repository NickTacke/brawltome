import type { ObjectStore } from '@brawltome/foundation'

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
