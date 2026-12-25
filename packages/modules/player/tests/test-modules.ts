import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import { playerModule } from '../index'

export { playerFactsById } from './fixtures/player-facts'
export {
  insertAlias,
  insertCareerLegends,
  insertLeaderboardName,
  insertSeasonStarts,
  ladderWriter,
} from './fixtures/standings'

// the modules player depends on come first, since a test database needs their tables too
export const playerTestModules = [...apiKeysTestModules, playerModule] as const
