import type { ApiUsageContract } from '@brawltome/contracts'
import type { ModuleRuntime } from '@brawltome/foundation'

export type ApiClientAdmission = { outcome: 'admitted' } | { outcome: 'rate-limited'; retryAfterSeconds: number }

// what a client used of one part of the api. null asks for an account that never made a key
export type UsageReader = (clientId: string | null) => Promise<ApiUsageContract>

export type ApiKeysRuntime = ModuleRuntime & {
  apiKeys: {
    // counts one request of a client against its budget (request-admission's api-client actor)
    admitClient: (client: { clientId: string; requestLimitPerWindow: number }) => Promise<ApiClientAdmission>
    // one for each part of the api that counts what its clients use
    usageReaders: readonly UsageReader[]
  }
}
