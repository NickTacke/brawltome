import type { ModuleRuntime } from '@brawltome/foundation'
import type { ArtHosts } from '../art-addresses'
import type { ObjectStore } from '../object-store'

export type ReplaysRuntime = ModuleRuntime & {
  replays: {
    // where replay files and timelines are kept; null without a bucket (local development)
    files: ObjectStore | null
    // the public art bucket, with the addresses its files and matches' art packs are served at; null without one, and
    // then no art is exported
    art: { store: ObjectStore; hosts: ArtHosts } | null
    // accounts allowed to upload any replay, for testing (REPLAY_OPERATOR_ACCOUNTS)
    operatorAccountIds: readonly string[]
    // whether everyone sees replays and match pages; until then only the operators do (REPLAYS_OPEN)
    isOpen: boolean
  }
}
