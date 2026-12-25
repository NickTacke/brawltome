import type { AnyRouter } from '@tanstack/react-router'
import { forgetSteps } from '../matches/memory/page-memory'
import { railAccount } from '../rail/use-rail-account'

// what was loaded for the visitor goes with their session, so no page still shows it when they or someone else goes back
export async function leaveAccount(router: AnyRouter): Promise<void> {
  railAccount.showSignedOut()
  forgetSteps()
  router.clearCache()
  await router.invalidate()
}
