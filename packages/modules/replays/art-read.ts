import type { MatchDetailContract } from '@brawltome/contracts'
import { queueMatchArt } from './art-queue'
import type { ArtState, StoredMatchRow } from './match-row'
import type { ReplaysDeps } from './model'

// what the match page and the replay api both need to answer where a match's art is. artBaseUrl is null when this
// process has no art bucket
export type ArtReadDeps = Pick<ReplaysDeps, 'database' | 'artStore'> & { artBaseUrl: string | null }

// a queued or failed export keeps the last good manifest, so its address is given whatever the state
function artOf(row: StoredMatchRow, state: ArtState, artBaseUrl: string | null): MatchDetailContract['art'] {
  const manifestUrl = artBaseUrl && row.artManifestKey ? `${artBaseUrl}/${row.artManifestKey}` : null

  return { state, manifestUrl, baseUrl: artBaseUrl }
}

// nothing drew the art of a match the replay api brought in, so the visitor opening it asks for it; the page shows
// the legends once the worker is through
export async function artFor(deps: ArtReadDeps, row: StoredMatchRow): Promise<MatchDetailContract['art']> {
  if (!deps.artStore || row.artState !== 'none' || !row.hasTimeline) {
    return artOf(row, row.artState, deps.artBaseUrl)
  }

  const isQueued = await queueMatchArt(deps.database.sql, row.id)

  if (isQueued) {
    return artOf(row, 'queued', deps.artBaseUrl)
  }

  // another visit queued it first, or its art finished since the row was read
  const [current] = await deps.database.sql<Array<{ artState: ArtState }>>`
    SELECT art_state AS "artState" FROM replays.matches WHERE id = ${row.id}
  `

  return artOf(row, current?.artState ?? row.artState, deps.artBaseUrl)
}
