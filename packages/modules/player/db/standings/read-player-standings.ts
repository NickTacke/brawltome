import type { LadderModeContract, SeasonStartContract } from '@brawltome/contracts'
import type { Database, Queryable } from '@brawltome/foundation'
import type { KnownPlayer, NamesById } from '../../domain/player-names'
import { knownPlayer, namesOf, readableAliases } from '../../domain/player-names'
import type { PlayerLadder, SeasonOf, SeasonStanding, SeenStanding } from '../../domain/player-standing'
import { newestStanding, ofNewestSeason } from '../../domain/player-standing'
import { seasonAt } from '../../domain/season-starts'
import { readStoredNames } from '../names/read-stored-names'
import type { SeenStandingRow } from './read-seen-standings'
import { readLadderStandings, readRefreshedStandings } from './read-seen-standings'

export type PlayerStandings = KnownPlayer & {
  otherNames: string[]
  // each from the newest season we saw them play that mode in
  oneVsOne: SeasonStanding | null
  // best rating first
  twoVsTwo: Array<SeasonStanding & { partner: KnownPlayer }>
  soloTwoVsTwo: SeasonStanding | null
}

type LadderStanding = PlayerLadder & { brawlhallaId: number; standing: SeasonStanding }

function ladderKey({ brawlhalla_id, mode, partner_id }: SeenStandingRow): string {
  return `${brawlhalla_id}:${mode}:${partner_id}`
}

function seenStanding(row: SeenStandingRow | undefined): SeenStanding | null {
  if (!row) {
    return null
  }

  return {
    region: row.region,
    rating: row.rating,
    peakRating: row.peak_rating,
    tier: row.tier,
    wins: row.wins,
    games: row.games,
    seenAt: row.seen_at,
  }
}

function mergeStandings(
  ladderRows: readonly SeenStandingRow[],
  refreshRows: readonly SeenStandingRow[],
  seasonOf: SeasonOf,
): LadderStanding[] {
  const ladderByKey = new Map(ladderRows.map((row) => [ladderKey(row), row]))
  const refreshByKey = new Map(refreshRows.map((row) => [ladderKey(row), row]))
  const eitherByKey = new Map([...refreshByKey, ...ladderByKey])

  return [...eitherByKey].flatMap(([key, { brawlhalla_id, mode, partner_id }]) => {
    const standing = newestStanding(seenStanding(ladderByKey.get(key)), seenStanding(refreshByKey.get(key)), seasonOf)

    return standing ? [{ brawlhallaId: brawlhalla_id, mode, partnerId: partner_id, standing }] : []
  })
}

// null for a player with neither a name nor a standing
function playerStandings(
  brawlhallaId: number,
  standings: readonly LadderStanding[],
  namesById: NamesById,
): PlayerStandings | null {
  const names = namesOf(brawlhallaId, namesById)

  if (!names && standings.length === 0) {
    return null
  }

  const standingIn = (mode: LadderModeContract) => standings.find((ladder) => ladder.mode === mode)?.standing ?? null

  const teams = standings.flatMap(({ partnerId, standing }) =>
    partnerId === null ? [] : [{ partner: knownPlayer(partnerId, namesById), ...standing }],
  )

  return {
    brawlhallaId,
    name: names?.name ?? null,
    otherNames: names ? readableAliases(brawlhallaId, names) : [],
    oneVsOne: standingIn('1v1'),
    twoVsTwo: ofNewestSeason(teams),
    soloTwoVsTwo: standingIn('solo2v2'),
  }
}

async function readStandingsAndNames(sql: Queryable, askedIds: readonly number[], seasonOf: SeasonOf) {
  const [ladderRows, refreshRows] = await Promise.all([
    readLadderStandings(sql, askedIds),
    readRefreshedStandings(sql, askedIds),
  ])

  const standings = mergeStandings(ladderRows, refreshRows, seasonOf)
  const partnerIds = standings.flatMap(({ partnerId }) => partnerId ?? [])
  const namesById = await readStoredNames(sql, [...askedIds, ...partnerIds])

  return { standings, namesById }
}

// in the order asked, without the ids we never saw. a repeated id counts once
export async function readPlayerStandings(
  database: Database,
  seasons: readonly SeasonStartContract[],
  brawlhallaIds: readonly number[],
): Promise<PlayerStandings[]> {
  const askedIds = [...new Set(brawlhallaIds)]

  if (askedIds.length === 0) {
    return []
  }

  const { standings, namesById } = await database.sql.begin('isolation level repeatable read read only', (sql) =>
    readStandingsAndNames(sql, askedIds, (seenAt) => seasonAt(seasons, seenAt)),
  )

  const standingsById = Map.groupBy(standings, ({ brawlhallaId }) => brawlhallaId)

  return askedIds
    .map((brawlhallaId) => playerStandings(brawlhallaId, standingsById.get(brawlhallaId) ?? [], namesById))
    .filter((player) => player !== null)
}
