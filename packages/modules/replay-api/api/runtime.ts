import type { ModuleRuntime } from '@brawltome/foundation'

export type ApiClientAdmission = { outcome: 'admitted' } | { outcome: 'rate-limited'; retryAfterSeconds: number }

export type ReplayApiRuntime = ModuleRuntime & {
  replayApi: {
    // counts one request of a client against the budget its key carries (request-admission's api-client actor)
    admitApiClient: (client: { clientId: string; requestLimitPerWindow: number }) => Promise<ApiClientAdmission>
  }
}
