import type { ModuleRuntime } from '@brawltome/foundation'

export type ApiClientAdmission = { outcome: 'admitted' } | { outcome: 'rate-limited'; retryAfterSeconds: number }

export type ApiKeysRuntime = ModuleRuntime & {
  apiKeys: {
    // counts one request of a client against its budget (request-admission's api-client actor)
    admitClient: (client: { clientId: string; requestLimitPerWindow: number }) => Promise<ApiClientAdmission>
  }
}
