import type { Accounts } from '@brawltome/accounts'
import type { Database, ModuleLogger } from '@brawltome/foundation'
import type { ObjectStore } from './object-store'

export type ReplaysDeps = {
  database: Database
  objectStore: ObjectStore
  // the public art bucket; null when this process has none, and then no art is exported
  artStore: ObjectStore | null
  accounts: Accounts
  logger: ModuleLogger
}

// artFormat is null from a worker that can't export art, and setFormat (the pre-drawn sets' format) from one whose
// export can't draw sets or a match from them. a parse claim leaves setFormat out
export type WorkerReport = { build: string; patches: string[]; artFormat: number | null; setFormat?: number | null }
