import type { BrawltomeModule } from '@brawltome/foundation'
import { createDesktopSignInProcedures } from './api/procedures'
import { createDesktopSignIn } from './migrations/0001-create-desktop-sign-in'

export { createPostgresDesktopSignIn, type DesktopSignIn } from './db/postgres-desktop-sign-in'
export { LINK_LIFETIME_SECONDS, type LinkPoll } from './domain/links'
export type { TokenAuthentication } from './domain/tokens'
export { formatUserCode, parseUserCode, type UserCode } from './domain/user-codes'

const migrations = [createDesktopSignIn] as const

export const desktopSignInModule = {
  name: 'desktop-sign-in' as const,
  dependsOn: ['accounts'],
  migrations,
  routes: createDesktopSignInProcedures,
} satisfies BrawltomeModule
