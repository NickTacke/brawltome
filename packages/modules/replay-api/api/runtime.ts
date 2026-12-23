import type { ApiKeysRuntime } from '@brawltome/api-keys'
import type { ReplaysRuntime } from '@brawltome/replays'

// replays' part brings the buckets the parses are read from and stored in, api-keys' part counts the requests of a key
export type ReplayApiRuntime = ReplaysRuntime & ApiKeysRuntime
