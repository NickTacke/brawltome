import type { Telemetry } from '@brawltome/telemetry'

// telemetry that fails never fails the plan it reports on
export function recorder(telemetry: Telemetry | undefined) {
  return (write: (active: Telemetry) => void) => {
    if (!telemetry) {
      return
    }

    try {
      write(telemetry)
    } catch {
      return
    }
  }
}
