import type { ModuleRuntime } from '@brawltome/foundation'
import type { ObjectStore } from '../object-store'

export type ReplaysRuntime = ModuleRuntime & {
  replays: {
    // where replay files and timelines are kept; null without a bucket (local development)
    files: ObjectStore | null
    // the public art bucket and the address it is served at; null without one, and then no art is exported
    art: { store: ObjectStore; baseUrl: string } | null
    // accounts allowed to upload any replay, for testing (REPLAY_OPERATOR_ACCOUNTS)
    operatorAccountIds: readonly string[]
    // whether everyone sees replays and match pages; until then only the operators do (REPLAYS_OPEN)
    isOpen: boolean
  }
}
