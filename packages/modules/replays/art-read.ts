import type { MatchDetailContract } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import type { ArtHosts } from './art-addresses'
import { artAddressesOf } from './art-addresses'
import { queueMatchArt, queuePublicArt, raiseWaitingArt } from './art-queue'
import { openMatch } from './match-expiry'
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

// its file is being played again, and the drawing waits for that
export function artWaitingOnRead(row: StoredMatchRow, artHosts: ArtHosts | null): MatchDetailContract['art'] {
  return artOf(row, 'queued', artHosts)
}

// a match nobody asked art of yet, such as one the replay api brought in, is queued by whoever asks first: the
// visitor opening the page, or a client reading its art. the legends show once the worker is through
export async function artFor(deps: ArtReadDeps, row: StoredMatchRow): Promise<MatchDetailContract['art']> {
  const sql = deps.database.sql

  if (row.artState === 'queued') {
    await raiseWaitingArt(sql, row.id)
  }

  if (!isArtUnasked(deps, row)) {
    return artOf(row, row.artState, deps.artHosts)
  }

  const isQueued = await queueMatchArt(sql, row.id)

  if (isQueued) {
    return artOf(row, 'queued', deps.artHosts)
  }

  // another visit or a public key queued it first
  await raiseWaitingArt(sql, row.id)

  return currentArtOf(deps, row)
}

// for art whose state changed since the row was read
async function currentArtOf(deps: ArtReadDeps, row: StoredMatchRow): Promise<MatchDetailContract['art']> {
  const [current] = await deps.database.sql<Array<{ artState: ArtState }>>`
    SELECT art_state AS "artState" FROM replays.matches WHERE id = ${row.id}
  `

  return artOf(row, current?.artState ?? row.artState, deps.artHosts)
}

// there is art to draw, and nobody has asked for it. a match that gave up its line has nothing to draw until its file
// is played again
function isArtUnasked(deps: ArtReadDeps, row: StoredMatchRow): boolean {
  return deps.artStore !== null && row.artState === 'none' && row.hasTimeline && row.timelineKey !== null
}

// the cleanup took its line since the parse was found done. its art comes back with the line, so it isn't none
function isWithoutLine(row: StoredMatchRow): boolean {
  return row.hasTimeline && row.timelineKey === null
}

// a parse's art as it stands, queueing nothing: null while nobody has asked for it. published clients read null as
// not known yet and ask for the art itself, but none as a match that never gets any
export async function peekParseArt(deps: ArtReadDeps, digest: string): Promise<MatchDetailContract['art'] | null> {
  const row = deps.artHosts ? await matchOfFile(deps.database.sql, digest, findMatchRow) : null

  if (!row) {
    return noArt
  }

  if (isArtUnasked(deps, row) || isWithoutLine(row)) {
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
): Promise<MatchDetailContract['art'] | 'not-done'> {
  const row = deps.artHosts ? await matchOfFile(deps.database.sql, digest, openMatch) : null

  if (!row) {
    return noArt
  }

  if (isWithoutLine(row)) {
    return 'not-done'
  }

  return withoutEmptyAddresses(await artFor(deps, row))
}

// the same for a public replay-api key: new art goes last in the queue, and none is queued past the daily total of all
// public keys. art somebody asked for before is answered at the total too
export async function readPublicParseArt(
  deps: ArtReadDeps,
  digest: string,
  dailyTotal: number,
): Promise<MatchDetailContract['art'] | 'total-used-up' | 'not-done'> {
  const row = deps.artHosts ? await matchOfFile(deps.database.sql, digest, openMatch) : null

  if (!row) {
    return noArt
  }

  if (isWithoutLine(row)) {
    return 'not-done'
  }

  if (!isArtUnasked(deps, row)) {
    return withoutEmptyAddresses(artOf(row, row.artState, deps.artHosts))
  }

  const outcome = await queuePublicArt(deps.database.sql, row.id, dailyTotal)

  if (outcome === 'total-used-up') {
    return outcome
  }

  return withoutEmptyAddresses(await currentArtOf(deps, row))
}

// none carries no addresses, so a caller can read the state alone
function withoutEmptyAddresses(art: MatchDetailContract['art']): MatchDetailContract['art'] {
  return art.state === 'none' ? noArt : art
}

async function matchOfFile(
  sql: Sql,
  digest: string,
  find: typeof findMatchRow | typeof openMatch,
): Promise<StoredMatchRow | null> {
  const [match] = await sql<Array<{ id: string }>>`SELECT id FROM replays.matches WHERE digest = ${digest}`

  if (!match) {
    return null
  }

  // the file's own match may since have been merged into another, and that one holds the art
  return find(sql, match.id)
}
