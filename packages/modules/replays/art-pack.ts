import { gunzipSync } from 'node:zlib'
import { parseArtPath, verifyArtFile } from './art-paths'
import { MAX_ART_FILE_BYTES, MAX_ART_PACK_FILES, MAX_ART_PACK_UNZIPPED_BYTES } from './limits'

// the files only one match draws with, in one object: its manifest, the art groups cut down for it and its animation
// packs. about forty single objects a match would cost more to write than to keep. files other matches share, such as
// sheets, stay objects of their own
//
// a pack is a length (4 bytes, big endian), that many bytes of json, { format, files: [[path, byte length], ...] },
// then the files in that order, each gzipped by itself so it is served as it lies. the replay worker writes it
// (apps/replay-worker/src/art-pack.ts)

export const PACK_MANIFEST = 'manifest.json'

const PACK_FORMAT = 1
const LENGTH_BYTES = 4

// gzipped, by path
export type ArtPack = Map<string, Uint8Array>

export function readArtPack(bytes: Uint8Array): ArtPack | { reason: string } {
  const entries = readEntries(bytes)

  if ('reason' in entries) {
    return entries
  }

  const pack: ArtPack = new Map()
  let offset = entries.filesOffset

  for (const [path, byteLength] of entries.files) {
    if (pack.has(path)) {
      return { reason: `the art pack holds ${path} twice` }
    }

    pack.set(path, bytes.subarray(offset, offset + byteLength))
    offset += byteLength
  }

  if (offset !== bytes.byteLength) {
    return { reason: `the art pack is ${bytes.byteLength} bytes, its index names ${offset}` }
  }

  return pack
}

export function isPackedPath(path: string): boolean {
  const kind = parseArtPath(path)?.kind

  return path === PACK_MANIFEST || kind === 'art' || kind === 'anim'
}

// every file unzipped and checked as a single upload is. the manifest comes back parsed, its own check is the caller's
export function openArtPack(pack: ArtPack): { manifest: unknown; files: Map<string, Uint8Array> } | { reason: string } {
  const files = new Map<string, Uint8Array>()
  let manifest: unknown = null
  let unzippedBytes = 0

  for (const [path, gzipped] of pack) {
    if (!isPackedPath(path)) {
      return { reason: `the art pack holds ${path.slice(0, 80)}, which is not a match's own file` }
    }

    const bytes = unzip(gzipped)

    if (!bytes) {
      return { reason: `the art pack's ${path} is not gzip, or over ${MAX_ART_FILE_BYTES} bytes` }
    }

    unzippedBytes += bytes.byteLength

    if (unzippedBytes > MAX_ART_PACK_UNZIPPED_BYTES) {
      return { reason: `the art pack unzips to over ${MAX_ART_PACK_UNZIPPED_BYTES} bytes` }
    }

    if (path === PACK_MANIFEST) {
      manifest = readJson(bytes)
      continue
    }

    const problem = verifyArtFile(path, bytes)

    if (problem) {
      return { reason: `the art pack: ${problem}` }
    }

    files.set(path, bytes)
  }

  if (manifest === null) {
    return { reason: 'the art pack has no manifest' }
  }

  return { manifest, files }
}

function readEntries(bytes: Uint8Array): { files: Array<[string, number]>; filesOffset: number } | { reason: string } {
  if (bytes.byteLength < LENGTH_BYTES) {
    return { reason: 'the art pack has no index' }
  }

  const indexLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0)
  const filesOffset = LENGTH_BYTES + indexLength
  const index = readJson(bytes.subarray(LENGTH_BYTES, filesOffset))

  if (!isIndex(index)) {
    return { reason: `the art pack's index is not one of format ${PACK_FORMAT}` }
  }

  if (index.files.length > MAX_ART_PACK_FILES) {
    return { reason: `the art pack holds ${index.files.length} files, over ${MAX_ART_PACK_FILES}` }
  }

  return { files: index.files, filesOffset }
}

function isIndex(value: unknown): value is { files: Array<[string, number]> } {
  if (typeof value !== 'object' || value === null || !('format' in value) || !('files' in value)) {
    return false
  }

  return value.format === PACK_FORMAT && Array.isArray(value.files) && value.files.every(isEntry)
}

function isEntry(value: unknown): value is [string, number] {
  if (!Array.isArray(value) || value.length !== 2) {
    return false
  }

  const entry: unknown[] = value
  const byteLength = entry[1]

  return (
    typeof entry[0] === 'string' && typeof byteLength === 'number' && Number.isInteger(byteLength) && byteLength > 0
  )
}

// null for anything but gzip, and for a file that unzips past the size of a single upload
function unzip(gzipped: Uint8Array): Uint8Array | null {
  try {
    return gunzipSync(gzipped, { maxOutputLength: MAX_ART_FILE_BYTES })
  } catch {
    return null
  }
}

function readJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return null
  }
}
