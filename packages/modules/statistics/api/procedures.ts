import { seasonLegendsSchema } from '@brawltome/contracts'
import type { ModuleRuntime } from '@brawltome/foundation'
import { createReadCache, internalProcedure } from '@brawltome/foundation'
import { readSeasonLegends } from './read-season-legends'

// the collector adds a few hundred players an hour, which barely moves a share
const seasonLegendsLifetimeMs = 60 * 60 * 1000

export function createStatisticsProcedures({ database, logger }: ModuleRuntime) {
  // checked before it is kept, so an answer the route can't give never replaces a good one
  async function readChecked() {
    try {
      return seasonLegendsSchema.parse(await readSeasonLegends(database))
    } catch (error) {
      // the cache answers with the last good one, so nobody would notice otherwise
      logger.error('statistics.season_legends.read_failed', error)

      throw error
    }
  }

  const cachedSeasonLegends = createReadCache(readChecked, seasonLegendsLifetimeMs)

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

  return { seasonLegends }
}
