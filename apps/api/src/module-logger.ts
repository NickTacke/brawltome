import type { ModuleLogger } from '@brawltome/foundation'
import type { Telemetry } from '@brawltome/telemetry'
import { failureMessageOf } from './failure-message'

export function createModuleLogger(logger: Pick<Telemetry['logger'], 'error'>): ModuleLogger {
  return {
    error(event, error, attributes) {
      if (error === undefined) {
        logger.error(event, undefined, attributes)

        return
      }

      logger.error(event, error, { ...attributes, failure: failureMessageOf(error) })
    },
  }
}
