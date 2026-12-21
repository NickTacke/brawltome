import type { Database } from './database'

// where a module reports a failure it handles itself; the process fills it with its telemetry logger
export type ModuleLogger = {
  error(event: string, error?: unknown, attributes?: Readonly<Record<string, unknown>>): void
}

export type ModuleRuntime = {
  // no env: a module that needs config gets it through a runtime part of its own, never the whole process env
  database: Database
  logger: ModuleLogger
}
