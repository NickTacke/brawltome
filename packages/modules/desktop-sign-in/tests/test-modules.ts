import { accountsTestModules } from '@brawltome/accounts/testing'
import { desktopSignInModule } from '../index'

// links and tokens belong to accounts, so a test database needs accounts' tables too, in this order
export const desktopSignInTestModules = [...accountsTestModules, desktopSignInModule] as const
