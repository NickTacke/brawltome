import type { BrawltomeModule } from '@brawltome/foundation'
import { createAccountApiProcedures } from './api/account-procedures'
import type { ApiKeysRuntime } from './api/runtime'
import { createApiKeys } from './migrations/0001-create-api-keys'

export type { InputRules } from './api/invalid-request'
export { createKeyedOrInternalProcedure, createKeyedProcedure, keySecurity } from './api/keyed-procedure'
export type { ApiClientAdmission, ApiKeysRuntime, UsageReader } from './api/runtime'
export { authenticateKey, lockApiClient } from './db/authentication'
export { createSiteKey, listSiteKeys, revokeSiteKey, setSiteRequestLimit } from './db/site-keys'
export {
  type ApiClient,
  DEFAULT_REQUEST_LIMIT_PER_WINDOW,
  KeyRevokedError,
  SiteHasKeyError,
} from './domain/clients'
export { keyPrefixOf } from './domain/keys'

const migrations = [createApiKeys] as const

export const apiKeysModule = {
  name: 'api-keys' as const,
  dependsOn: ['accounts'],
  migrations,
  routes: createAccountApiProcedures,
} satisfies BrawltomeModule<ApiKeysRuntime>
