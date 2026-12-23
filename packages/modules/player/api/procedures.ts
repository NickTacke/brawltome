import { createInternalProcedures } from './internal'
import { createPublicProcedures } from './players'
import type { PlayerRuntime } from './runtime'

export function createPlayerProcedures(runtime: PlayerRuntime) {
  return { ...createPublicProcedures(runtime), ...createInternalProcedures(runtime) }
}
