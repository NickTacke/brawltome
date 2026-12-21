import type { ModuleRuntime } from '@brawltome/foundation'

// a property, not a method, so filling this with the process's telemetry metrics only typechecks while their catalog
// defines this counter
type SearchMetrics = {
  add: (name: 'search_requests_total', value: number, labels: Readonly<Record<string, string>>) => void
}

export type DiscoveryRuntime = ModuleRuntime & {
  discovery: {
    // where searches are counted; null where nothing reads the counts
    metrics: SearchMetrics | null
  }
}
