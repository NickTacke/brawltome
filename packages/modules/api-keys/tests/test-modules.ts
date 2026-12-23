import { accountsTestModules } from '@brawltome/accounts/testing'
import { apiKeysModule } from '../index'

// a client can belong to an account, so a test database needs accounts' tables too, in this order
export const apiKeysTestModules = [...accountsTestModules, apiKeysModule] as const
