import type { Accounts } from '@brawltome/accounts'
import type { Database, ModuleLogger } from '@brawltome/foundation'
import type { ObjectStore } from './domain/object-store'

export type ReplaysDeps = {
  database: Database
  objectStore: ObjectStore
  // the public art bucket; null when this process has none, and then no art is exported
  artStore: ObjectStore | null
  accounts: Accounts
  logger: ModuleLogger
}

// patches have a bh-native process running on the worker; libraryPatches are loaded when a replay needs them, and a
// worker without a library leaves them out. busyPatches have replays waiting on the worker already. artFormat is null
// from a worker that can't export art, and setFormat (the pre-drawn sets' format) from one whose export can't draw sets
// or a match from them. a parse claim leaves setFormat out
export type WorkerReport = {
  build: string
  patches: string[]
  libraryPatches?: string[]
  busyPatches?: string[]
  artFormat: number | null
  setFormat?: number | null
}
