import { createInternalProcedures } from './internal'
import { createPublicProcedures } from './replays'
import type { ReplaysRuntime } from './runtime'

export function createReplayProcedures(runtime: ReplaysRuntime) {
  return {
    ...createInternalProcedures(runtime),
    ...createPublicProcedures(runtime),
  }
}
