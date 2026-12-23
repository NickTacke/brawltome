import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { LiveArtJob } from './art-lease'
import { findLiveArtJob, finishArtWithFailure, restartArtJob } from './art-lease'
import { readManifestPaths } from './art-manifest'
import { openArtPack, readArtPack } from './art-pack'
import { parseArtPath } from './art-paths'
import type { SetIndex } from './art-set-index'
import { readSetIndex } from './art-set-index'
import { unstoredArtPaths } from './art-stored'
import { unstoredSheetsProblem } from './art-upload'
import type { CompleteOutcome } from './jobs'
import { artPackKey, manifestKey } from './keys'
import { MAX_ART_FILE_BYTES, MAX_MERGE_HOPS } from './limits'
import type { ReplaysDeps } from './model'
import type { ObjectStore } from './object-store'

// the worker's last answer for an art job: the manifest (none for a warm or predraw job), the map files it exported,
// and a predraw job's set index. nothing is stored unless every file named is already in the art bucket. a match job
// may answer with an art pack instead, which holds the manifest and the files only that match draws with

export type ArtMap = { patch: string; mapId: number; path: string }

export type ArtResult = {
  manifest: unknown | null
  maps: ArtMap[]
  artFormat: number
  // the set index a predraw job drew; a worker from before the sets sends none
  setIndex?: string | null
}

export type PackedArtResult = Pick<ArtResult, 'maps' | 'artFormat'> & { pack: Uint8Array }

// what a finished match job puts in the art bucket: its manifest, or its pack
type MatchArtObject = { keyOf: typeof manifestKey; bytes: Uint8Array; contentType: string }

type MatchLine = { build: string; timelineKey: string | null }

// map_id is a postgres integer
const MAX_MAP_ID = 2_147_483_647

export async function completeArtJob(
  deps: ReplaysDeps,
  jobId: string,
  leaseToken: string,
  result: ArtResult,
): Promise<CompleteOutcome> {
  const artStore = deps.artStore

  if (!artStore) {
    throw new Error(`complete art job ${jobId}: this process has no art bucket`)
  }

  const sql = deps.database.sql
  const job = await findLiveArtJob(sql, jobId, leaseToken)

  if (job === 'not-found' || job === 'lease-lost') {
    return job
  }

  if (job.kind === 'predraw') {
    return completePredraw({ sql, artStore }, { ...job, leaseToken }, result)
  }

  const problem = await resultProblem(sql, job, result)

  if (problem) {
    return failResult(sql, { id: jobId, leaseToken }, problem)
  }

  if (job.kind === 'warm') {
    return storeMaps(sql, { id: jobId, leaseToken }, result)
  }

  const manifest: MatchArtObject = {
    keyOf: manifestKey,
    bytes: new TextEncoder().encode(JSON.stringify(result.manifest)),
    contentType: 'application/json',
  }

  return storeMatchArt({ sql, artStore }, { ...job, leaseToken }, result, manifest)
}

export async function completePackedArtJob(
  deps: ReplaysDeps,
  jobId: string,
  leaseToken: string,
  { pack: packBytes, maps, artFormat }: PackedArtResult,
): Promise<CompleteOutcome> {
  const artStore = deps.artStore

  if (!artStore) {
    throw new Error(`complete art job ${jobId}: this process has no art bucket`)
  }

  const sql = deps.database.sql
  const job = await findLiveArtJob(sql, jobId, leaseToken)

  if (job === 'not-found' || job === 'lease-lost') {
    return job
  }

  const packed = await readCheckedPack(sql, job, packBytes)

  if ('reason' in packed) {
    return failResult(sql, { id: jobId, leaseToken }, packed.reason)
  }

  const result: ArtResult = { manifest: packed.manifest, maps, artFormat }
  const problem = await resultProblem(sql, job, result, packed.paths)

  if (problem) {
    return failResult(sql, { id: jobId, leaseToken }, problem)
  }

  const pack: MatchArtObject = { keyOf: artPackKey, bytes: packBytes, contentType: 'application/octet-stream' }

  return storeMatchArt({ sql, artStore }, { ...job, leaseToken }, result, pack)
}

// a pack's files are checked as single uploads are, the sheets its art groups name included
async function readCheckedPack(
  sql: Sql,
  job: LiveArtJob,
  bytes: Uint8Array,
): Promise<{ manifest: unknown; paths: ReadonlySet<string> } | { reason: string }> {
  if (job.kind !== 'match') {
    return { reason: `a ${job.kind} job has no art pack` }
  }

  const pack = readArtPack(bytes)

  if ('reason' in pack) {
    return pack
  }

  const opened = openArtPack(pack)

  if ('reason' in opened) {
    return opened
  }

  for (const [path, file] of opened.files) {
    const problem = await unstoredSheetsProblem(sql, path, file)

    if (problem) {
      return { reason: problem }
    }
  }

  return { manifest: opened.manifest, paths: new Set(opened.files.keys()) }
}

async function failResult(
  sql: Sql,
  job: { id: string; leaseToken: string },
  problem: string,
): Promise<CompleteOutcome> {
  const failure = { code: 'export-failed' as const, message: problem.slice(0, 500) }
  const outcome = await finishArtWithFailure(sql, job, failure, null)

  // given back means the line was replaced, which a result answers as for a lost lease
  return outcome === 'failed' ? 'failed' : 'lease-lost'
}

async function completePredraw(
  stores: { sql: Sql; artStore: ObjectStore },
  job: LiveArtJob & { leaseToken: string },
  result: ArtResult,
): Promise<CompleteOutcome> {
  const checked = await readPredrawIndex(stores, job, result)

  if ('reason' in checked) {
    return failResult(stores.sql, job, checked.reason)
  }

  return storeSetIndex(stores.sql, job, { path: checked.path, format: checked.index.format })
}

// packedPaths came with the result, so the art bucket needn't hold them
async function resultProblem(
  sql: Sql,
  job: LiveArtJob,
  result: ArtResult,
  packedPaths: ReadonlySet<string> = new Set(),
): Promise<string | null> {
  if (!Number.isInteger(result.artFormat) || result.artFormat < 1 || result.artFormat > 32767) {
    return `art format ${result.artFormat} is not a format number`
  }

  if (result.setIndex) {
    return 'only a predraw job names a set index'
  }

  const badMap = result.maps.find((map) => !isMapEntry(map, job.patch))

  if (badMap) {
    return `the map entry ${JSON.stringify(badMap).slice(0, 200)} is not a map file of patch ${job.patch}`
  }

  const manifestPaths = pathsOf(job, result.manifest)

  if ('reason' in manifestPaths) {
    return manifestPaths.reason
  }

  const singlePaths = manifestPaths.paths.filter((path) => !packedPaths.has(path))
  const missing = await unstoredArtPaths(sql, [...singlePaths, ...result.maps.map((map) => map.path)])

  if (missing.length > 0) {
    return `the art bucket lacks ${missing.length} named files, such as ${missing[0]}`
  }

  return null
}

// a predraw job's only answer is its set index: an index of its own patch, in the art bucket with every file it names,
// so a match job handed it never waits on a set that will never come
async function readPredrawIndex(
  stores: { sql: Sql; artStore: ObjectStore },
  job: LiveArtJob,
  result: ArtResult,
): Promise<{ path: string; index: SetIndex } | { reason: string }> {
  if (result.manifest !== null || result.maps.length > 0) {
    return { reason: 'a predraw job has no manifest or map files' }
  }

  const path = result.setIndex

  if (!path || parseArtPath(path)?.kind !== 'set-index') {
    return { reason: `${String(path)} is not a set index path` }
  }

  const [unstored] = await unstoredArtPaths(stores.sql, [path])

  if (unstored) {
    return { reason: `the art bucket lacks the set index ${path}` }
  }

  const bytes = await stores.artStore.get(path)

  if (!bytes) {
    return { reason: `the art bucket lacks the set index ${path}` }
  }

  const index = readSetIndex(JSON.parse(new TextDecoder().decode(bytes)))

  if ('reason' in index) {
    return { reason: `${path}: ${index.reason}` }
  }

  if (index.patch !== job.patch) {
    return { reason: `${path} is the set index of patch ${index.patch}, not ${job.patch}` }
  }

  const missing = await unstoredArtPaths(stores.sql, index.sets)

  if (missing.length > 0) {
    return {
      reason: `the art bucket lacks ${missing.length} files ${path} names, such as ${missing[0]}`,
    }
  }

  return { path, index }
}

function pathsOf(job: LiveArtJob, manifest: unknown): { paths: string[] } | { reason: string } {
  if (job.kind === 'warm') {
    return manifest === null ? { paths: [] } : { reason: 'a warm job has no manifest' }
  }

  if (manifest === null) {
    return { reason: 'a match job needs a manifest' }
  }

  if (JSON.stringify(manifest).length > MAX_ART_FILE_BYTES) {
    return { reason: 'the manifest is over the size cap' }
  }

  return readManifestPaths(manifest)
}

function isMapEntry(map: ArtMap, patch: string): boolean {
  const isMapId = Number.isInteger(map.mapId) && map.mapId >= 0 && map.mapId <= MAX_MAP_ID

  return map.patch === patch && isMapId && parseArtPath(map.path)?.kind === 'map'
}

// a later index of the patch replaces the one before: both name only stored sets. the index's set format is kept
// with it, so a worker whose export draws another format is never handed it. the first index in a format is art nobody
// has looked at, so it starts switched off. a later one in it starts switched on, unless an operator has switched off
// another patch in it; a redraw in the same format keeps the switch
async function storeSetIndex(
  sql: Sql,
  job: LiveArtJob & { leaseToken: string },
  index: { path: string; format: number },
): Promise<CompleteOutcome> {
  return finishJob(sql, job, async (transaction) => {
    await transaction`
      INSERT INTO replays.set_indexes (patch, path, format, is_used)
      SELECT ${job.patch}, ${index.path}, ${index.format}::smallint, coalesce(bool_and(is_used), false)
      FROM replays.set_indexes WHERE format = ${index.format} AND patch <> ${job.patch}
      ON CONFLICT (patch) DO UPDATE SET
        path = excluded.path,
        format = excluded.format,
        is_used = CASE
          WHEN replays.set_indexes.format = excluded.format THEN replays.set_indexes.is_used
          ELSE excluded.is_used
        END,
        updated_at = clock_timestamp()
    `

    return 'done'
  })
}

async function storeMaps(
  sql: Sql,
  job: { id: string; leaseToken: string },
  result: ArtResult,
): Promise<CompleteOutcome> {
  return finishJob(sql, job, async (transaction) => {
    await saveMaps(transaction, result)

    return 'done'
  })
}

async function storeMatchArt(
  stores: { sql: Sql; artStore: ObjectStore },
  job: LiveArtJob & { leaseToken: string },
  result: ArtResult,
  object: MatchArtObject,
): Promise<CompleteOutcome> {
  const { sql, artStore } = stores
  const matchId = job.matchId

  if (matchId === null) {
    throw new Error(`store the art of job ${job.id}: the job names no match`)
  }

  const line = await lineOf(sql, matchId)

  // a re-parse replaced the line this art was drawn from; the job goes back to run again on the new one
  if (!line || line.timelineKey !== job.timelineKey) {
    await restartArtJob(sql, job, { isLeaseLive: true })

    return 'lease-lost'
  }

  const survivorId = await survivingMatchId(sql, matchId)
  const key = object.keyOf(survivorId, line.build, job.leaseToken)

  // the object first, so a match marked ready always has one
  await artStore.put(key, object.bytes, object.contentType)

  let replacedKeys: string[] = []

  const outcome = await finishJob(sql, job, async (transaction) => {
    const marked = await markReady(transaction, { ...job, matchId, survivorId }, key, result)

    if (marked === 'line-replaced') {
      return marked
    }

    replacedKeys = marked.replacedKeys

    return marked.isOutdated ? 'run-again' : 'done'
  })

  // an accepted one replaces the ones before it; a refused one goes itself. a page still loading a replaced pack loses
  // the files it hasn't read yet, which a reload mends
  const unusedKeys = outcome === 'completed' ? replacedKeys : [key]

  for (const unusedKey of unusedKeys) {
    await deleteUnlessInUse(stores, unusedKey)
  }

  return outcome
}

// a key may still be in use: a duplicate completion of the same attempt published it, or a merged match still
// points at a manifest its survivor replaced
export async function deleteUnlessInUse(stores: { sql: Sql; artStore: ObjectStore }, key: string): Promise<void> {
  const [inUse] = await stores.sql`SELECT 1 FROM replays.matches WHERE art_manifest_key = ${key} LIMIT 1`

  if (inUse) {
    return
  }

  await stores.artStore.delete(key)
}

// line-replaced when a re-parse replaced the line since the check before the manifest was written. art in a format
// older than one first reported while its job ran is kept but stays queued: the format re-queue passed this match by
async function markReady(
  transaction: TransactionSql,
  job: { id: string; matchId: string; survivorId: string; timelineKey: string | null },
  key: string,
  result: ArtResult,
): Promise<{ replacedKeys: string[]; isOutdated: boolean } | 'line-replaced'> {
  const matchIds = [...new Set([job.matchId, job.survivorId])]

  const matches = await transaction<Array<{ id: string; timelineKey: string | null; manifestKey: string | null }>>`
    SELECT id, timeline_key AS "timelineKey", art_manifest_key AS "manifestKey" FROM replays.matches
    WHERE id = ANY(${matchIds}::uuid[])
    ORDER BY id
    FOR UPDATE
  `

  const exported = matches.find((match) => match.id === job.matchId)

  if (exported?.timelineKey !== job.timelineKey) {
    return 'line-replaced'
  }

  const isOutdated = await isOutdatedWhileRunning(transaction, job.id, result.artFormat)
  const state = isOutdated ? 'queued' : 'ready'

  await saveMaps(transaction, result)

  await transaction`
    UPDATE replays.matches SET art_state = ${state}, art_manifest_key = ${key}, art_format = ${result.artFormat},
      art_failure = NULL
    WHERE id = ANY(${matchIds}::uuid[])
  `

  const replacedKeys = matches.flatMap((match) =>
    match.manifestKey && match.manifestKey !== key ? [match.manifestKey] : [],
  )

  return { replacedKeys: [...new Set(replacedKeys)], isOutdated }
}

// only a newer format first reported after the claim counts: one reported before it is a format the worker no longer
// runs (a rollback), and comparing with it would export the match again forever
async function isOutdatedWhileRunning(transaction: TransactionSql, jobId: string, format: number): Promise<boolean> {
  const [outdated] = await transaction<Array<{ isOutdated: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM replays.art_formats AS newer, replays.art_jobs AS job
      WHERE job.id = ${jobId} AND newer.format > ${format} AND newer.first_seen_at > job.claimed_at
    ) AS "isOutdated"
  `

  return outdated?.isOutdated ?? false
}

async function lineOf(sql: Sql, matchId: string): Promise<MatchLine | null> {
  const [line] = await sql<MatchLine[]>`
    SELECT build, timeline_key AS "timelineKey" FROM replays.matches WHERE id = ${matchId}
  `

  return line ?? null
}

// a match merged into another shows the art under the one it was merged into
async function survivingMatchId(sql: Sql, matchId: string): Promise<string> {
  let currentId = matchId

  for (let hop = 0; hop < MAX_MERGE_HOPS; hop++) {
    const [row] = await sql<Array<{ mergedInto: string | null }>>`
      SELECT merged_into AS "mergedInto" FROM replays.matches WHERE id = ${currentId}
    `

    if (!row?.mergedInto) {
      return currentId
    }

    currentId = row.mergedInto
  }

  return currentId
}

async function saveMaps(transaction: TransactionSql, result: ArtResult): Promise<void> {
  for (const map of result.maps) {
    await transaction`
      INSERT INTO replays.map_files (patch, map_id, path) VALUES (${map.patch}, ${map.mapId}, ${map.path})
      ON CONFLICT (patch, map_id) DO UPDATE SET path = excluded.path
    `
  }
}

type Written = 'done' | 'line-replaced' | 'run-again'

// the lease is checked again under the row lock, so an attempt that lost it in the meantime writes nothing. a job whose
// line was replaced, or whose art must be drawn again, goes back to the queue
async function finishJob(
  sql: Sql,
  job: { id: string; leaseToken: string },
  write: (transaction: TransactionSql) => Promise<Written>,
): Promise<CompleteOutcome> {
  return sql.begin(async (transaction) => {
    const [locked] = await transaction<Array<{ ok: boolean }>>`
      SELECT (status = 'processing' AND lease_token = ${job.leaseToken} AND lease_expires_at > clock_timestamp()) AS ok
      FROM replays.art_jobs WHERE id = ${job.id} FOR UPDATE
    `

    if (!locked?.ok) {
      return 'lease-lost' as const
    }

    const written = await write(transaction)

    if (written !== 'done') {
      await restartArtJob(transaction, job, { isLeaseLive: true })

      // a replaced line answers as for a lost lease; art to draw again was still taken
      return written === 'line-replaced' ? ('lease-lost' as const) : ('completed' as const)
    }

    await transaction`
      UPDATE replays.art_jobs SET status = 'completed', lease_token = NULL, lease_expires_at = NULL,
        updated_at = clock_timestamp()
      WHERE id = ${job.id}
    `

    return 'completed' as const
  })
}
