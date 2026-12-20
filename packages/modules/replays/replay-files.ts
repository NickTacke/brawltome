import { createHash } from 'node:crypto'
import type { ObjectStore, TransactionSql } from '@brawltome/foundation'
import { replayKey } from './keys'
import { MAX_REPLAY_BYTES } from './limits'
import type { ReplaysDeps } from './model'

// a replay file as a request hands it over, whether a site upload or a replay-api parse

// a File fits; its size is checked before it's read, so an oversized file never lands in memory twice
export type UploadFile = { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }

export type FileRejection = 'too-large' | 'not-a-replay'

// a replay is a zlib stream; checking its header keeps obvious junk out of the bucket
export function checkReplayBytes(bytes: Uint8Array): FileRejection | null {
  if (bytes.byteLength > MAX_REPLAY_BYTES) {
    return 'too-large'
  }

  if (bytes.byteLength < 2 || bytes[0] !== 0x78 || bytes[1] !== 0xda) {
    return 'not-a-replay'
  }

  return null
}

/** `sha256:<hex>` of the file's bytes, the id every table of the module knows a file by. */
export function digestOf(bytes: Uint8Array): string {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`
}

export type ReplayFile = { digest: string; bytes: Uint8Array }

export type ReadReplayFile = { file: ReplayFile } | { rejection: FileRejection }

/** Reads an uploaded file and its digest, unless it is too large or plainly not a replay. */
export async function readReplayFile(upload: UploadFile): Promise<ReadReplayFile> {
  if (upload.size > MAX_REPLAY_BYTES) {
    return { rejection: 'too-large' }
  }

  const bytes = new Uint8Array(await upload.arrayBuffer())
  const rejection = checkReplayBytes(bytes)

  if (rejection) {
    return { rejection }
  }

  return { file: { digest: digestOf(bytes), bytes } }
}

// the file goes to the bucket before its row exists, so a row always has its file; a file without a row is
// harmless and the next request with the same bytes reuses it
export async function storeReplayFile(
  deps: Pick<ReplaysDeps, 'database' | 'objectStore'>,
  file: ReplayFile,
): Promise<void> {
  const [stored] = await deps.database.sql<Array<{ deleted: boolean }>>`
    SELECT deleted_at IS NOT NULL AS deleted FROM replays.replay_files WHERE digest = ${file.digest}
  `

  if (stored && !stored.deleted) {
    return
  }

  await deps.objectStore.put(replayKey(file.digest), file.bytes, 'application/octet-stream')
}

/**
 * Gives a stored file its row, so the cleanup can find it, and counts a row deleted earlier again. Every request
 * that keeps a file goes through here, and everything that deletes a file's bytes holds the same row, so a file
 * whose bytes went while the request was on its way gets them back before the row says they are there.
 */
export async function trackReplayFile(
  objectStore: ObjectStore,
  transaction: TransactionSql,
  file: ReplayFile,
): Promise<void> {
  const [stored] = await transaction<Array<{ deleted: boolean }>>`
    SELECT deleted_at IS NOT NULL AS deleted FROM replays.replay_files WHERE digest = ${file.digest} FOR UPDATE
  `

  if (stored?.deleted) {
    await objectStore.put(replayKey(file.digest), file.bytes, 'application/octet-stream')
  }

  await transaction`
    INSERT INTO replays.replay_files (digest, byte_size) VALUES (${file.digest}, ${file.bytes.byteLength})
    ON CONFLICT (digest) DO UPDATE SET deleted_at = NULL
  `
}
