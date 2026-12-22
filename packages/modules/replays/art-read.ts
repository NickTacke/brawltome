import type { MatchDetailContract } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import type { ArtHosts } from './art-addresses'
import { artAddressesOf } from './art-addresses'
import { queueMatchArt, raiseWaitingArt } from './art-queue'
import type { Priority } from './job-priority'
import type { ArtState, StoredMatchRow } from './match-row'
import { findMatchRow } from './match-row'
import type { ReplaysDeps } from './model'

// what the match page and the replay api both need to answer where a match's art is. artHosts is null when this
// process has no art bucket
export type ArtReadDeps = Pick<ReplaysDeps, 'database' | 'artStore'> & { artHosts: ArtHosts | null }

const noArt: MatchDetailContract['art'] = { state: 'none', manifestUrl: null, baseUrl: null }

// a queued or failed export keeps the last good manifest, so its address is given whatever the state
function artOf(row: StoredMatchRow, state: ArtState, artHosts: ArtHosts | null): MatchDetailContract['art'] {
  if (!artHosts) {
    return { state, manifestUrl: null, baseUrl: null }
  }

  return { state, ...artAddressesOf(row.artManifestKey, artHosts) }
}

// a match nobody asked art of yet, such as one the replay api brought in, is queued by whoever asks first: the
// visitor opening the page, or a client reading its art. the legends show once the worker is through
export async function artFor(
  deps: ArtReadDeps,
  row: StoredMatchRow,
  priority?: Priority,
): Promise<MatchDetailContract['art']> {
  if (row.artState === 'queued' && !priority?.isLowPriority) {
    await raiseWaitingArt(deps.database.sql, row.id)
  }

  if (!isArtUnasked(deps, row)) {
    return artOf(row, row.artState, deps.artHosts)
  }

  const isQueued = await queueMatchArt(deps.database.sql, row.id, priority)

  if (isQueued) {
    return artOf(row, 'queued', deps.artHosts)
  }

  // another visit queued it first, or its art finished since the row was read
  const [current] = await deps.database.sql<Array<{ artState: ArtState }>>`
    SELECT art_state AS "artState" FROM replays.matches WHERE id = ${row.id}
  `

  return artOf(row, current?.artState ?? row.artState, deps.artHosts)
}

// there is art to draw, and nobody has asked for it
function isArtUnasked(deps: ArtReadDeps, row: StoredMatchRow): boolean {
  return deps.artStore !== null && row.artState === 'none' && row.hasTimeline
}

// a parse's art as it stands, queueing nothing: null while nobody has asked for it. published clients read null as
// not known yet and ask for the art itself, but none as a match that never gets any
export async function peekParseArt(deps: ArtReadDeps, digest: string): Promise<MatchDetailContract['art'] | null> {
  const row = deps.artHosts ? await matchOfFile(deps.database.sql, digest) : null

  if (!row) {
    return noArt
  }

  if (isArtUnasked(deps, row)) {
    return null
  }

  return withoutEmptyAddresses(artOf(row, row.artState, deps.artHosts))
}

// asks for a parse's art, so it is queued unless it was before. a parse has art once its file is a BrawlTome match,
// which every ranked game is. nothing is drawn for the rest, nor for a match the game recorded no timeline for, and a
// process without an art bucket serves nothing, whatever the match row says
export async function readParseArt(
  deps: ArtReadDeps,
  digest: string,
  priority?: Priority,
): Promise<MatchDetailContract['art']> {
  if (!deps.artHosts) {
    return noArt
  }

  const row = await matchOfFile(deps.database.sql, digest)

  if (!row) {
    return noArt
  }

  return withoutEmptyAddresses(await artFor(deps, row, priority))
}

// none carries no addresses, so a caller can read the state alone
function withoutEmptyAddresses(art: MatchDetailContract['art']): MatchDetailContract['art'] {
  return art.state === 'none' ? noArt : art
}

async function matchOfFile(sql: Sql, digest: string): Promise<StoredMatchRow | null> {
  const [match] = await sql<Array<{ id: string }>>`SELECT id FROM replays.matches WHERE digest = ${digest}`

  if (!match) {
    return null
  }

  // the file's own match may since have been merged into another, and that one holds the art
  return findMatchRow(sql, match.id)
}
