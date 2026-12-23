import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import { playerModule } from '../index'

// the modules player depends on come first, since a test database needs their tables too
export const playerTestModules = [...apiKeysTestModules, playerModule] as const
