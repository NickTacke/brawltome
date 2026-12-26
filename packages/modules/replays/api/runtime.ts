import type { ApiKeysRuntime } from '@brawltome/api-keys'
import type { ArtHosts } from '../domain/art/art-addresses'
import type { ObjectStore } from '../domain/object-store'

// api-keys' part counts the requests of a key
export type ReplaysRuntime = ApiKeysRuntime & {
  replays: {
    // where replay files and timelines are kept; null without a bucket (local development)
    files: ObjectStore | null
    // the public art bucket, with the addresses its files and matches' art packs are served at; null without one, and
    // then no art is exported
    art: { store: ObjectStore; hosts: ArtHosts } | null
    // accounts allowed to upload any replay, and any number a day (REPLAY_OPERATOR_ACCOUNTS)
    operatorAccountIds: readonly string[]
    // whether everyone sees replays and match pages; until then only the operators do (REPLAYS_OPEN)
    isOpen: boolean
  }
}
