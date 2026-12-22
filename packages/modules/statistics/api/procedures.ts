import { legendPicksSchema, seasonLegendsSchema } from '@brawltome/contracts'
import type { ModuleRuntime } from '@brawltome/foundation'
import { createReadCache, internalProcedure } from '@brawltome/foundation'
import { readLegendPicks } from './read-legend-picks'
import { readSeasonLegends } from './read-season-legends'

// the collector adds a few hundred players an hour, which barely moves a share
const legendsLifetimeMs = 60 * 60 * 1000

export function createStatisticsProcedures({ database, logger }: ModuleRuntime) {
  // checked before it is kept, so an answer the route can't give never replaces a good one
  function keepChecked<Answer>(failureEvent: string, read: () => Promise<Answer>) {
    return createReadCache(async () => {
      try {
        return await read()
      } catch (error) {
        // the cache answers with the last good one, so nobody would notice otherwise
        logger.error(failureEvent, error)

        throw error
      }
    }, legendsLifetimeMs)
  }

  const cachedLegendPicks = keepChecked('statistics.legend_picks.read_failed', async () =>
    legendPicksSchema.parse(await readLegendPicks(database)),
  )

  const cachedSeasonLegends = keepChecked('statistics.season_legends.read_failed', async () =>
    seasonLegendsSchema.parse(await readSeasonLegends(database)),
  )

  const legendPicks = internalProcedure
    .route({
      method: 'GET',
      path: '/legends/picks',
      operationId: 'statistics.legendPicks',
      summary:
        "Each legend's pick rate and win rate this season among players from diamond up, and how the same players' picks changed since last season",
      tags: ['statistics'],
    })
    .output(legendPicksSchema)
    .handler(() => cachedLegendPicks())

  const seasonLegends = internalProcedure
    .route({
      method: 'GET',
      path: '/legends/season',
      operationId: 'statistics.seasonLegends',
      summary: "Each legend's pick rate against last season and its win rate, among players from diamond up",
      tags: ['statistics'],
    })
    .output(seasonLegendsSchema)
    .handler(() => cachedSeasonLegends())

  return { legendPicks, seasonLegends }
}
