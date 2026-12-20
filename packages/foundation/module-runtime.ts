import type { Database } from './database'
import type { ObjectStore } from './object-store'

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
  // no env: a module gets config through a named field here once it needs some, never the whole process env
  database: Database
  logger: ModuleLogger
  // absent where nothing reads the counts
  metrics?: ModuleMetrics
  // where modules keep files outside Postgres (replay files and timelines); absent where no module needs it
  objectStore?: ObjectStore
  // accounts allowed to upload any replay, for testing (REPLAY_OPERATOR_ACCOUNTS)
  replayOperatorAccountIds?: readonly string[]
  // whether everyone sees replays and match pages; until then only the operators do (REPLAYS_OPEN)
  replaysOpen?: boolean
  // the public bucket of replay art and the address it is served at (ART_R2_BUCKET and ART_BASE_URL)
  replayArt?: { store: ObjectStore; baseUrl: string }
  // counts one request of a replay-api client against the budget its key carries (request-admission's api-client
  // actor); absent where nothing serves the replay api
  admitApiClient?: (client: { clientId: string; requestLimitPerWindow: number }) => Promise<ApiClientAdmission>
}

export type ApiClientAdmission = { outcome: 'admitted' } | { outcome: 'rate-limited'; retryAfterSeconds: number }
