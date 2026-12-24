import { createSeasonStartsReader } from '../db/ladder/read-season-starts'
import { createInternalProcedures } from './internal'
import { createPublicProcedures } from './players'
import type { PlayerRuntime } from './runtime'

export function createPlayerProcedures(runtime: PlayerRuntime) {
  // one reader for both, because finding the season starts goes through the whole rating history
  const cachedSeasonStarts = createSeasonStartsReader(runtime.database)

  return {
    ...createPublicProcedures(runtime, cachedSeasonStarts),
    ...createInternalProcedures(runtime, cachedSeasonStarts),
  }
}
