import type { RankedObservation, RankedValues } from '../domain/ranked-observation'
import { isRepeatedV0Answer, withNewerObservation, withNewerOneVsOneObservation } from '../domain/ranked-observation'
import type { MainLegend, RankedSnapshot, RatingHistoryPoint } from '../ranked/model'
import { deriveObservedRatingDirection } from '../ranked/model'
import type { CrawlOnlyRow } from './crawl-only-standings'
import { crawlOnlyFixedTeams, crawlOnlySoloQueue } from './crawl-only-standings'
import type {
  FixedTeamRow,
  HistoryRow,
  LegendRow,
  ObservationValuesRow,
  RefreshedProfileRow,
  SoloQueueRow,
  ValuesRow,
} from './ranked-profile-rows'

export type RankedSnapshotRows = {
  profile: RefreshedProfileRow
  legends: LegendRow[]
  fixedTeams: FixedTeamRow[]
  soloQueue: SoloQueueRow[]
  history: HistoryRow[]
  crawlOnly: CrawlOnlyRow[]
}

function values(row: ValuesRow): RankedValues {
  return {
    rating: row.rating,
    peakRating: row.peak_rating,
    tier: row.tier,
    wins: row.wins,
    games: row.games,
  }
}

function observation(row: ObservationValuesRow): RankedObservation {
  return {
    rating: row.observation_rating,
    peakRating: row.observation_peak_rating,
    tier: row.observation_tier,
    wins: row.observation_wins,
    games: row.observation_games,
    observedAt: row.observation_observed_at,
  }
}

function mapOneVsOne(profile: RefreshedProfileRow): RankedSnapshot['oneVsOne'] {
  const oneVsOne = withNewerOneVsOneObservation(
    { ...values(profile), region: profile.region },
    { ...observation(profile), region: profile.observation_region },
    profile.last_success_at,
  )

  return { ...oneVsOne, globalRank: profile.global_rank, regionRank: profile.region_rank }
}

function currentSeasonMainLegend(profile: RefreshedProfileRow): MainLegend | null {
  if (!profile.ranked_main_legend_id || !profile.ranked_main_legend_name_key) {
    return null
  }

  return {
    legendId: profile.ranked_main_legend_id,
    legendNameKey: profile.ranked_main_legend_name_key,
    source: 'current-season',
  }
}

function mapLegend(row: LegendRow): RankedSnapshot['rankedLegends'][number] {
  return { legendId: row.legend_id, legendNameKey: row.legend_name_key, ...values(row) }
}

function mapFixedTeam(row: FixedTeamRow, refreshedAt: Date): RankedSnapshot['fixedTeams'][number] {
  return {
    brawlhallaIdOne: row.brawlhalla_id_one,
    brawlhallaIdTwo: row.brawlhalla_id_two,
    teamName: row.team_name,
    region: row.region,
    globalRank: row.global_rank,
    ...withNewerObservation(values(row), observation(row), refreshedAt),
  }
}

function mapSoloQueue(row: SoloQueueRow, refreshedAt: Date): RankedSnapshot['soloQueue'][number] {
  return {
    secondPlayerId: row.second_player_id,
    teamName: row.team_name,
    region: row.region,
    globalRank: row.global_rank,
    ...withNewerObservation(values(row), observation(row), refreshedAt),
  }
}

function mapHistoryPoint(row: HistoryRow): RatingHistoryPoint {
  return {
    rating: row.rating,
    peakRating: row.peak_rating,
    tier: row.tier,
    wins: row.wins,
    games: row.games,
    // installed overlays reject a source they don't know, so ladder points go out as the kind they already know
    source: row.history_source === 'v2-legacy' ? 'legacy-v2' : 'v0-player-snapshot',
    recordedAt: row.recorded_at,
  }
}

function standing({ games, recorded_at }: HistoryRow) {
  return { games, at: recorded_at }
}

function withoutRepeatedAnswers(newestFirst: HistoryRow[]): HistoryRow[] {
  return newestFirst.filter((row, index) => {
    if (row.history_source !== 'v0-player-snapshot') {
      return true
    }

    const ladder = newestFirst.find((earlier, at) => at > index && earlier.history_source === 'ladder')

    return !ladder || !isRepeatedV0Answer(standing(row), standing(ladder))
  })
}

export function mapRankedSnapshot(rows: RankedSnapshotRows): RankedSnapshot {
  const refreshedAt = rows.profile.last_success_at
  const ratingHistory = withoutRepeatedAnswers(rows.history).map(mapHistoryPoint)

  return {
    oneVsOne: mapOneVsOne(rows.profile),
    rankedLegends: rows.legends.map(mapLegend),
    mainLegend: currentSeasonMainLegend(rows.profile),
    fixedTeams: [
      ...rows.fixedTeams.map((row) => mapFixedTeam(row, refreshedAt)),
      ...crawlOnlyFixedTeams(rows.crawlOnly),
    ],
    soloQueue: [...rows.soloQueue.map((row) => mapSoloQueue(row, refreshedAt)), ...crawlOnlySoloQueue(rows.crawlOnly)],
    ratingHistory,
    observedRatingDirection: deriveObservedRatingDirection(ratingHistory),
  }
}
