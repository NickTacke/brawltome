import type { Database } from './database'

// where a module reports a failure it handles itself; the process fills it with its telemetry logger
export type ModuleLogger = {
  error(event: string, error?: unknown, attributes?: Readonly<Record<string, unknown>>): void
}

// the counters modules report. a property, not a method, so filling this with the process's telemetry metrics only
// typechecks while their catalog defines every name here
type ModuleMetricName = 'search_requests_total'

type ModuleMetrics = {
  add: (name: ModuleMetricName, value: number, labels: Readonly<Record<string, string>>) => void
}

export type ModuleRuntime = {
  // no env: a module that needs config gets it through a runtime part of its own, never the whole process env
  database: Database
  logger: ModuleLogger
  // absent where nothing reads the counts
  metrics?: ModuleMetrics
}
