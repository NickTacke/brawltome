// the rust side serializes the same shape

export type SignInProblem = 'cancelled' | 'expired' | 'offline' | 'unavailable' | 'updateRequired'

export type Account =
  | { state: 'signedOut'; problem: SignInProblem | null }
  | { state: 'starting' }
  | { state: 'waitingForApproval'; userCode: string }
  | { state: 'signedIn'; name: string; canUpload: boolean }

const problemTexts: Record<SignInProblem, string> = {
  cancelled: 'Cancelled in the browser',
  expired: 'The code ran out',
  offline: 'No connection to BrawlTome',
  unavailable: 'BrawlTome is down',
  updateRequired: 'Update required',
}

export function problemText(problem: SignInProblem): string {
  return problemTexts[problem]
}
