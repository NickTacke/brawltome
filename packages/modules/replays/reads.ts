import type { MatchDetailContract, MyReplayContract } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import { legendNamesOf } from '@brawltome/match-insights'
import type { ArtReadDeps } from './art-read'
import { artFor, artWaitingOnRead } from './art-read'
import { replayKey } from './domain/keys'
import { winningSlots } from './domain/match-result'
import type { ObjectStore } from './domain/object-store'
import { storedRejection } from './domain/rejection'
import { readExtract } from './extracts'
import { insightsOf, logInsightsFailure } from './insights'
import type { MapPictures } from './map-picture'
import { mapKey } from './map-picture'
import { readArrivals } from './match-arrivals'
import { openMatch, reviveMatch } from './match-expiry'
import { mapFileUrlOf } from './match-map-file'
import type { StoredMatchRow } from './match-row'
import { findShownMatchRow } from './match-row'
import { summaryOf } from './match-summary'
import { matchTimelinePathOf } from './match-timeline'
import type { ReplaysDeps } from './model'
import { playbackPathOf } from './playback'

type PlayerRow = Omit<MatchDetailContract['players'][number], 'isWinner' | 'legendKey' | 'brawlhallaId'> & {
  matchId: string
  // 0 for a player whose replay has none
  brawlhallaId: number
  skinId: number | null
  startingStocks: number | null
}

// the game's own replay file names: [11.00] BigCrystalTemple.replay
export function replayFileName(patch: string, mapName: string): string {
  return `[${patch}] ${mapName.replaceAll(/\s+/g, '')}.replay`
}

async function playersOf(sql: Sql, matchIds: string[]): Promise<PlayerRow[]> {
  if (matchIds.length === 0) {
    return []
  }

  const rows = await sql<PlayerRow[]>`
    SELECT match_id AS "matchId", slot, brawlhalla_id AS "brawlhallaId", name, team, legend_id AS "legendId",
      legend_name AS "legendName", skin_id AS "skinId", damage_dealt AS "damageDealt",
      damage_taken AS "damageTaken", kos, deaths, suicides, team_kos AS "teamKos", clashes, dodges,
      air_dodges AS "airDodges", jumps, air_jumps AS "airJumps",
      dashes, dash_jumps AS "dashJumps", time_in_air_ms AS "timeInAirMs", time_on_ground_ms AS "timeOnGroundMs",
      time_on_wall_ms AS "timeOnWallMs", score, starting_stocks AS "startingStocks", weapons
    FROM replays.match_players WHERE match_id IN ${sql(matchIds)}
    ORDER BY match_id, slot
  `

  // bigint arrives as a string from postgres.js
  return rows.map((row) => ({ ...row, brawlhallaId: Number(row.brawlhallaId) }))
}

export type MatchReadDeps = ArtReadDeps &
  Pick<ReplaysDeps, 'objectStore' | 'logger'> & {
    mapPictures: MapPictures
  }

// a match whose insights fail still has its page, without them
async function insightsOrNull(deps: MatchReadDeps, row: StoredMatchRow): Promise<MatchDetailContract['insights']> {
  try {
    return await insightsOf(deps, row)
  } catch (error) {
    logInsightsFailure(deps.logger, row.id, error)

    return null
  }
}

function withSkins(insights: MatchDetailContract['insights'], players: PlayerRow[]): MatchDetailContract['insights'] {
  if (!insights) {
    return null
  }

  const skinBySlot = new Map(players.map(({ slot, skinId }) => [slot, skinId]))
  const { summary } = insights
  const dressed = summary.players.map((player) => ({ ...player, skinId: skinBySlot.get(player.slot) ?? null }))

  return { ...insights, summary: { ...summary, players: dressed } }
}

// a hidden match is never opened, so asking for one neither keeps its data longer nor has its file played again
async function openShownMatch(sql: Sql, id: string): Promise<StoredMatchRow | null> {
  const isShown = (await findShownMatchRow(sql, id)) !== null

  return isShown ? openMatch(sql, id) : null
}

export async function getMatch(deps: MatchReadDeps, id: string): Promise<MatchDetailContract | null> {
  const sql = deps.database.sql
  const row = await openShownMatch(sql, id)

  if (!row) {
    return null
  }

  const isBeingRead = !row.timelineKey && (await isPlayedAgain(sql, row.digest))
  const players = await playersOf(sql, [row.id])
  const insights = await insightsOrNull(deps, row)
  // the page only plays back the matches it has insights for
  const playbackPath = insights && row.timelineKey ? playbackPathOf(row) : null
  // the replay viewer plays any match with a timeline, insights or not
  const timelinePath = row.timelineKey && row.hasTimeline ? matchTimelinePathOf(row) : null

  const winners = winningSlots(players, row.hasTeams, row.stocks)
  const pictures = await deps.mapPictures([row])
  const arrivals = await readArrivals(sql, [row.id])

  return {
    ...summaryOf(row, players, pictures.get(mapKey(row)) ?? null),
    playedAt: row.playedAt?.toISOString() ?? null,
    arrivedAt: arrivals.get(row.id)?.toISOString() ?? null,
    hasTeamDamage: row.hasTeamDamage,
    isReliable: row.isReliable,
    failedChecks: row.failedChecks,
    players: players.map(({ matchId: _matchId, startingStocks: _startingStocks, ...player }) => ({
      ...player,
      brawlhallaId: player.brawlhallaId || null,
      ...legendNamesOf({ id: player.legendId, name: player.legendName }),
      isWinner: winners.has(player.slot),
    })),
    replay: { available: !row.fileDeleted, patch: row.patch, fileName: replayFileName(row.patch, row.mapName) },
    insights: withSkins(insights, players),
    art: isBeingRead ? artWaitingOnRead(row, deps.artHosts) : await artFor(deps, row),
    mapFileUrl: await mapFileUrlOf(deps, row),
    playbackPath,
    timelinePath,
  }
}

// a match that gave up its line has its file played again by the first visitor
async function isPlayedAgain(sql: Sql, digest: string): Promise<boolean> {
  const isRevived = await sql.begin((transaction) => reviveMatch(transaction, digest))

  return isRevived || (await readExtract(sql, digest)).status === 'queued'
}

// the newest ones, and every one of the last hour, as a big drop is more than the limit and each links to its match
export async function listMyReplays(sql: Sql, accountId: string, limit = 50): Promise<MyReplayContract[]> {
  const rows = await sql<
    Array<{
      uploadId: string
      fileName: string | null
      status: string
      code: string | null
      matchId: string | null
      parsing: boolean
      createdAt: Date
    }>
  >`
    SELECT upload.id AS "uploadId", upload.file_name AS "fileName", upload.status,
      upload.rejection->>'code' AS code, link.match_id AS "matchId", upload.created_at AS "createdAt",
      EXISTS (SELECT 1 FROM replays.jobs AS job WHERE job.digest = upload.digest AND job.status = 'processing') AS parsing
    FROM replays.uploads AS upload
    LEFT JOIN replays.match_uploads AS link ON link.upload_id = upload.id
    WHERE upload.account_id = ${accountId}
    ORDER BY upload.created_at DESC, upload.id DESC
    LIMIT greatest(${limit}::bigint, (
      SELECT count(*) FROM replays.uploads
      WHERE account_id = ${accountId} AND created_at > clock_timestamp() - interval '1 hour'
    ))
  `

  return rows.map((row) => ({
    uploadId: row.uploadId,
    fileName: row.fileName,
    status: myStatus(row.status, row.parsing),
    rejection: storedRejection(row.code),
    matchId: row.matchId,
    createdAt: row.createdAt.toISOString(),
  }))
}

export type UploadState = Pick<MyReplayContract, 'uploadId' | 'status' | 'matchId' | 'rejection'>

// null for an upload that isn't the account's, or that went with its match
export async function readUpload(sql: Sql, accountId: string, uploadId: string): Promise<UploadState | null> {
  const [row] = await sql<Array<{ status: string; code: string | null; matchId: string | null; parsing: boolean }>>`
    SELECT upload.status, upload.rejection->>'code' AS code, link.match_id AS "matchId",
      EXISTS (SELECT 1 FROM replays.jobs AS job WHERE job.digest = upload.digest AND job.status = 'processing') AS parsing
    FROM replays.uploads AS upload
    LEFT JOIN replays.match_uploads AS link ON link.upload_id = upload.id
    WHERE upload.id = ${uploadId} AND upload.account_id = ${accountId}
  `

  if (!row) {
    return null
  }

  return {
    uploadId,
    status: myStatus(row.status, row.parsing),
    matchId: row.matchId,
    rejection: storedRejection(row.code),
  }
}

function myStatus(status: string, parsing: boolean): MyReplayContract['status'] {
  if (status === 'done') {
    return 'done'
  }

  if (status === 'rejected') {
    return 'rejected'
  }

  return parsing ? 'parsing' : 'waiting'
}

// 'gone' after its patch expired
export async function getReplayFile(
  deps: { database: { sql: Sql }; objectStore: ObjectStore },
  matchId: string,
): Promise<{ bytes: Uint8Array; fileName: string } | 'gone' | null> {
  const row = await findShownMatchRow(deps.database.sql, matchId)

  if (!row) {
    return null
  }

  if (row.fileDeleted) {
    return 'gone'
  }

  const bytes = await deps.objectStore.get(replayKey(row.digest))

  if (!bytes) {
    return 'gone'
  }

  return { bytes, fileName: replayFileName(row.patch, row.mapName) }
}
