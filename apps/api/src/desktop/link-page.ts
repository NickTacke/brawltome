import type { UserCode } from '@brawltome/desktop-sign-in'
import { formatUserCode } from '@brawltome/desktop-sign-in'

// the site's page to approve a sign-in on
export function linkPagePath(userCode: UserCode): string {
  return `/desktop/link?code=${formatUserCode(userCode)}`
}
