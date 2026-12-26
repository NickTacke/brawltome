import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import { clanModule } from '../index'

// the modules clan depends on come first, since a test database needs their tables too
export const clanTestModules = [...apiKeysTestModules, clanModule] as const
