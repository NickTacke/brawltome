import {
  metaLegendsSchema,
  mostPlayedLegendsSchema,
  nullablePlayerCareerProfileSchema,
  nullablePlayerReferenceSchema,
  playerRankedSummariesInputSchema,
  playerRankedSummariesSchema,
  playerReferenceByIdInputSchema,
  rankedLaddersSchema,
  seasonStartsSchema,
} from '@brawltome/contracts'
import type { ModuleRuntime } from '@brawltome/foundation'
import { createReadCache, internalProcedure } from '@brawltome/foundation'
import { createPostgresCareerPlayers } from '../db/career/postgres-career-players'
import { readRankedLadders } from '../db/ladder/read-ladders'
import { readSeasonStarts } from '../db/ladder/read-season-starts'
import { createPostgresPlayerReferences } from '../db/names/player-references'
import { readRankedSummaries } from '../db/ranked/read-summaries'
import { mapPlayerCareerProfile } from './map-career-profile'
import { readMetaLegends } from './read-meta-legends'
import { readMostPlayedLegends } from './read-most-played-legends'

// each read goes through the whole rating history
const seasonStartsLifetimeMs = 60 * 60 * 1000

// shares over a season of snapshots move by fractions of a percent in an hour, and the read sums every one of them
const mostPlayedLegendsLifetimeMs = 60 * 60 * 1000

// early in a season the crawl still adds players by the minute
const rankedLaddersLifetimeMs = 15 * 60 * 1000

export function createPlayerProcedures(runtime: ModuleRuntime) {
  const { database } = runtime
  const references = createPostgresPlayerReferences(database)
  const career = createPostgresCareerPlayers(database)
  const cachedSeasonStarts = createReadCache(() => readSeasonStarts(database), seasonStartsLifetimeMs)

  const cachedMostPlayedLegends = createReadCache(
    async () => readMostPlayedLegends(database, await cachedSeasonStarts()),
    mostPlayedLegendsLifetimeMs,
  )

  // the same season of snapshots as most played, so it moves as slowly
  const cachedMetaLegends = createReadCache(
    async () => readMetaLegends(database, await cachedSeasonStarts()),
    mostPlayedLegendsLifetimeMs,
  )

  const cachedRankedLadders = createReadCache(
    async () => readRankedLadders(database, await cachedSeasonStarts()),
    rankedLaddersLifetimeMs,
  )

  const rankedSummaries = internalProcedure
    .route({
      method: 'POST',
      path: '/players/ranked-summaries',
      operationId: 'player.rankedSummaries',
      summary: 'Ranked summaries of several players',
      tags: ['player'],
    })
    .input(playerRankedSummariesInputSchema)
    .output(playerRankedSummariesSchema)
    .handler(({ input }) => readRankedSummaries(database, input.ids))

  const referenceById = internalProcedure
    .route({
      method: 'GET',
      path: '/players/{id}/reference',
      operationId: 'player.referenceById',
      summary: 'Name and aliases of a player',
      tags: ['player'],
    })
    .input(playerReferenceByIdInputSchema)
    .output(nullablePlayerReferenceSchema)
    .handler(({ input }) => references.byId(input.id))

  const careerById = internalProcedure
    .route({
      method: 'GET',
      path: '/players/{id}/career',
      operationId: 'player.careerById',
      summary: 'Career profile of a player',
      tags: ['player'],
    })
    .input(playerReferenceByIdInputSchema)
    .output(nullablePlayerCareerProfileSchema)
    .handler(async ({ input }) => mapPlayerCareerProfile(await career.byId(input.id)))

  const seasonStarts = internalProcedure
    .route({
      method: 'GET',
      path: '/seasons',
      operationId: 'player.seasonStarts',
      summary: 'Start of every known ranked season',
      tags: ['player'],
    })
    .output(seasonStartsSchema)
    .handler(() => cachedSeasonStarts())

  const mostPlayedLegends = internalProcedure
    .route({
      method: 'GET',
      path: '/legends/most-played',
      operationId: 'player.mostPlayedLegends',
      summary: "Each legend's share of this season's ranked games",
      tags: ['player'],
    })
    .output(mostPlayedLegendsSchema)
    .handler(() => cachedMostPlayedLegends())

  const metaLegends = internalProcedure
    .route({
      method: 'GET',
      path: '/legends/meta',
      operationId: 'player.metaLegends',
      summary: "Each legend's share of this season's ranked games among players rated 2200+",
      tags: ['player'],
    })
    .output(metaLegendsSchema)
    .handler(() => cachedMetaLegends())

  const rankedLadders = internalProcedure
    .route({
      method: 'GET',
      path: '/ladders',
      operationId: 'player.rankedLadders',
      summary: 'How many players stand at each rating this season, by mode and region',
      tags: ['player'],
    })
    .output(rankedLaddersSchema)
    .handler(() => cachedRankedLadders())

  return {
    rankedSummaries,
    referenceById,
    careerById,
    seasonStarts,
    mostPlayedLegends,
    metaLegends,
    rankedLadders,
  }
}
