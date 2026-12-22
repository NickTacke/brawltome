import type { ArtPack } from './art-pack'
import { isPackedPath, PACK_MANIFEST, readArtPack } from './art-pack'
import { parseArtPath } from './art-paths'
import { ART_PACK_FILE, MATCH_ART_FOLDER } from './keys'
import type { ObjectStore } from './object-store'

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

const MATCH_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const ATTEMPT = /^[\w.-]{1,101}$/

export function createMatchArt(deps: { artStore: ObjectStore; cacheBytes: number }): MatchArt {
  // the packs in memory, the one read longest ago first
  const cached = new Map<string, CachedPack>()
  const reading = new Map<string, Promise<ArtPack | null>>()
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

    const read = readFromStore(key).finally(() => reading.delete(key))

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
