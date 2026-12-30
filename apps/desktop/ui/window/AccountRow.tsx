import type { ReactNode } from 'react'
import type { Account, SignInProblem } from './account'
import { problemText } from './account'

export type AccountActions = {
  // while one waits for its approval, this opens the browser again
  onSignIn: () => void
  onCancelSignIn: () => void
  onSignOut: () => void
}

type AccountRowProps = AccountActions & { account: Account }

export function AccountRow({ account, onSignIn, onCancelSignIn, onSignOut }: AccountRowProps) {
  switch (account.state) {
    case 'signedOut':
      return (
        <Row title="Upload my matches" detail={account.problem && <SignInProblemText problem={account.problem} />}>
          <RowButton label="Sign in" onClick={onSignIn} />
        </Row>
      )

    case 'starting':
      return (
        <Row title="Opening your browser" detail={null}>
          <RowButton label="Cancel" onClick={onCancelSignIn} />
        </Row>
      )

    case 'waitingForApproval':
      return (
        <Row title="Approve in your browser" detail={<span className="sign-in-code">{account.userCode}</span>}>
          <RowButton label="Open again" onClick={onSignIn} />
          <RowButton label="Cancel" onClick={onCancelSignIn} />
        </Row>
      )

    case 'signedIn':
      return (
        <Row title={account.name} detail="Signed in">
          <RowButton label="Sign out" onClick={onSignOut} />
        </Row>
      )
  }
}

function SignInProblemText({ problem }: { problem: SignInProblem }) {
  return <span className="sign-in-problem">{problemText(problem)}</span>
}

function Row({ title, detail, children }: { title: string; detail: ReactNode; children: ReactNode }) {
  return (
    <div className="setting-row account-row">
      <span className="account-text" aria-live="polite">
        <span className="setting">{title}</span>
        {detail !== null && <small>{detail}</small>}
      </span>
      <span className="account-buttons">{children}</span>
    </div>
  )
}

function RowButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="text-button" onClick={onClick}>
      {label}
    </button>
  )
}
