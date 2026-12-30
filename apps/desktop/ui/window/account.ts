// the rust side serializes the same shape

export type SignInProblem =
  | 'cancelled'
  | 'expired'
  | 'offline'
  | 'unavailable'
  | 'updateRequired'
  | 'signedOut'
  | 'unreadable'

export type Account =
  | { state: 'loading' }
  | { state: 'signedOut'; problem: SignInProblem | null }
  | { state: 'starting' }
  | { state: 'waitingForApproval'; userCode: string }
  | { state: 'signedIn'; name: string; canUpload: boolean }

export type NotSignedIn = Exclude<Account, { state: 'signedIn' }>

export type AccountActions = {
  // while one waits for its approval, this opens the browser again
  onSignIn: () => void
  onCancelSignIn: () => void
  onSignOut: () => void
}

const problemTexts: Record<SignInProblem, string> = {
  cancelled: 'Cancelled in the browser',
  expired: 'The code ran out',
  offline: 'No connection to BrawlTome',
  unavailable: "Couldn't sign in, try again in a minute",
  updateRequired: 'Update first, with Brawlhalla closed',
  signedOut: 'You were signed out',
  unreadable: "Couldn't read your sign-in",
}

export function problemText(problem: SignInProblem): string {
  return problemTexts[problem]
}

// each state has its button in the same place, so the second click of a double click would press the next one
const STEADY_AFTER_MS = 500

export type ClickGuard = { noteState: (state: Account['state']) => void; allow: (action: () => void) => void }

export function createClickGuard(nowMs: () => number): ClickGuard {
  let shownState: Account['state'] | null = null
  let changedAtMs = Number.NEGATIVE_INFINITY

  return {
    noteState(state) {
      if (state !== shownState) {
        shownState = state
        changedAtMs = nowMs()
      }
    },

    allow(action) {
      if (nowMs() - changedAtMs >= STEADY_AFTER_MS) {
        action()
      }
    },
  }
}
