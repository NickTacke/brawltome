import type { ReplaysRuntime } from '@brawltome/replays'

export type ApiClientAdmission = { outcome: 'admitted' } | { outcome: 'rate-limited'; retryAfterSeconds: number }

// replays' part brings the buckets the parses are read from and stored in
export type ReplayApiRuntime = ReplaysRuntime & {
  replayApi: {
    // counts one request of a client against the budget its key carries (request-admission's api-client actor)
    admitApiClient: (client: { clientId: string; requestLimitPerWindow: number }) => Promise<ApiClientAdmission>
  }
}
