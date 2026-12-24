import type { Database, ModuleLogger } from '@brawltome/foundation'
import { silentLogger } from '@brawltome/foundation/testing'
import type { PlayerRuntime } from '@brawltome/player'

// without boards or a search, which other modules hand in
export function playerRuntime(database: Database, logger: ModuleLogger = silentLogger): PlayerRuntime {
  return {
    database,
    logger,
    apiKeys: { admitClient: async () => ({ outcome: 'admitted' }), usageReaders: [] },
    player: { readBoardPlaces: async () => new Map(), searchPlayers: async () => [] },
  }
}
