import type { ArtPack } from './domain/art/art-pack'
import { isPackedPath, PACK_MANIFEST, readArtPack } from './domain/art/art-pack'
import { parseArtPath } from './domain/art/art-paths'
import { ART_PACK_FILE, MATCH_ART_FOLDER } from './domain/keys'
import type { ObjectStore } from './domain/object-store'

// serves the files of a match's art pack. a page asks for some forty of them within a second or two, so the packs read
// last stay in memory and the bucket is asked once

export type MatchArtFile =
  // gzipped as it lies in the pack
  | { status: 'packed'; gzipped: Uint8Array; contentType: string }
  // a file matches share, on the art host
  | { status: 'shared' }
  | { status: 'not-found' }

export type MatchArt = {
  // attempt is <build>-<lease>, the export that wrote the pack
  read(matchId: string, attempt: string, path: string): Promise<MatchArtFile>
}

type CachedPack = { pack: ArtPack; byteLength: number }

// bounds what packs on their way from the bucket hold in memory, whatever addresses are asked for
const READS_AT_ONCE = 8

const MATCH_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const ATTEMPT = /^[\w.-]{1,101}$/

export function createMatchArt(deps: { artStore: ObjectStore; cacheBytes: number }): MatchArt {
  // the packs in memory, the one read longest ago first
  const cached = new Map<string, CachedPack>()
  const reading = new Map<string, Promise<ArtPack | null>>()
  const readTurn = createTurns(READS_AT_ONCE)
  let cachedBytes = 0

  function keep(key: string, entry: CachedPack): void {
    cached.set(key, entry)
    cachedBytes += entry.byteLength

    for (const [oldestKey, oldest] of cached) {
      if (cachedBytes <= deps.cacheBytes) {
        return
      }

      cached.delete(oldestKey)
      cachedBytes -= oldest.byteLength
    }
  }

  async function readFromStore(key: string): Promise<ArtPack | null> {
    const bytes = await deps.artStore.get(key)

    if (!bytes) {
      return null
    }

    const pack = readArtPack(bytes)

    if ('reason' in pack) {
      throw new Error(`read art pack ${key}: ${pack.reason}`)
    }

    keep(key, { pack, byteLength: bytes.byteLength })

    return pack
  }

  async function packAt(key: string): Promise<ArtPack | null> {
    const hit = cached.get(key)

    if (hit) {
      cached.delete(key)
      cached.set(key, hit)

      return hit.pack
    }

    const running = reading.get(key)

    if (running) {
      return running
    }

    const read = readTurn(() => readFromStore(key)).finally(() => reading.delete(key))

    reading.set(key, read)

    return read
  }

  return {
    async read(matchId, attempt, path) {
      const contentType = path === PACK_MANIFEST ? 'application/json' : parseArtPath(path)?.contentType

      if (!contentType || !MATCH_ID.test(matchId) || !ATTEMPT.test(attempt)) {
        return { status: 'not-found' }
      }

      // sheets and map files are never in a pack
      if (!isPackedPath(path)) {
        return { status: 'shared' }
      }

      const pack = await packAt(`${MATCH_ART_FOLDER}/${matchId}/${attempt}/${ART_PACK_FILE}`)

      if (!pack) {
        return { status: 'not-found' }
      }

      const gzipped = pack.get(path)

      if (gzipped) {
        return { status: 'packed', gzipped, contentType }
      }

      return { status: path === PACK_MANIFEST ? 'not-found' : 'shared' }
    },
  }
}

// runs so many at once, and the rest in the order they came
function createTurns(atOnce: number): <T>(work: () => Promise<T>) => Promise<T> {
  const waiting: Array<() => void> = []
  let running = 0

  return async (work) => {
    if (running >= atOnce) {
      await new Promise<void>((resolve) => {
        waiting.push(resolve)
      })
    } else {
      running += 1
    }

    try {
      return await work()
    } finally {
      const next = waiting.shift()

      // the next in line takes over this turn
      if (next) {
        next()
      } else {
        running -= 1
      }
    }
  }
}
