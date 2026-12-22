import type { ReplayArtState } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import { MAX_MERGE_HOPS } from './limits'
import { isHidden } from './match-visibility'

export type MatchRow = {
  id: string
  mergedInto: string | null
  digest: string
  patch: string
  mapName: string
  modeName: string
  queue: string | null
  isRanked: boolean
  isCustom: boolean
  hasTeams: boolean
  hasTeamDamage: boolean
  stocks: number | null
  durationMs: number
  isReliable: boolean
  failedChecks: string[]
  parsedAt: Date
  fileDeleted: boolean
}

// the art_state column holds exactly what the page and the api report, so a new state has to be named there first
export type ArtState = ReplayArtState

export type StoredMatchRow = MatchRow & {
  build: string
  mapId: number
  timelineKey: string | null
  // set once it gave up its line
  insightsKey: string | null
  hasTimeline: boolean
  // kept off BrawlTome's own pages
  isHidden: boolean
  artState: ArtState
  artManifestKey: string | null
}

// the match with this id, or the one it was merged into
export async function findMatchRow(sql: Sql, id: string): Promise<StoredMatchRow | null> {
  let currentId = id

  for (let hop = 0; hop <= MAX_MERGE_HOPS; hop++) {
    const [row] = await sql<StoredMatchRow[]>`
      SELECT match.id, match.merged_into AS "mergedInto", match.digest, match.patch, match.map_name AS "mapName",
        match.mode_name AS "modeName", match.queue, match.is_ranked AS "isRanked", match.is_custom AS "isCustom",
        match.has_teams AS "hasTeams", match.has_team_damage AS "hasTeamDamage", match.stocks,
        match.duration_ms AS "durationMs", match.is_reliable AS "isReliable", match.failed_checks AS "failedChecks",
        match.parsed_at AS "parsedAt", file.deleted_at IS NOT NULL AS "fileDeleted", match.build,
        match.map_id AS "mapId", match.timeline_key AS "timelineKey",
        match.insights_key AS "insightsKey", match.has_timeline AS "hasTimeline",
        ${isHidden(sql)} AS "isHidden", match.art_state AS "artState", match.art_manifest_key AS "artManifestKey"
      FROM replays.matches AS match
      JOIN replays.replay_files AS file ON file.digest = match.digest
      WHERE match.id = ${currentId}
    `

    if (!row?.mergedInto) {
      return row ?? null
    }

    currentId = row.mergedInto
  }

  return null
}

// the match as BrawlTome's own pages may show it: null for a hidden one too
export async function findShownMatchRow(sql: Sql, id: string): Promise<StoredMatchRow | null> {
  const match = await findMatchRow(sql, id)

  return match?.isHidden ? null : match
}
