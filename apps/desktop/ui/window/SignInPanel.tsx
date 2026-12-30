import type { ReactNode } from 'react'
import type { AccountActions, NotSignedIn } from './account'
import { problemText } from './account'

type SignInPanelProps = Omit<AccountActions, 'onSignOut'> & { account: NotSignedIn }

// what the window shows until someone is signed in, as the overlay needs an account
export function SignInPanel({ account, onSignIn, onCancelSignIn }: SignInPanelProps) {
  switch (account.state) {
    case 'loading':
      return <Panel title="Signing in" note={null} />

    case 'signedOut':
      return (
        <Panel
          title="Sign in to use the overlay"
          note={account.problem !== null && <span className="sign-in-problem">{problemText(account.problem)}</span>}
        >
          <PanelButton label="Sign in" onClick={onSignIn} />
        </Panel>
      )

    case 'starting':
      return (
        <Panel title="Opening your browser" note={null}>
          <PanelButton label="Cancel" onClick={onCancelSignIn} />
        </Panel>
      )

    case 'waitingForApproval':
      return (
        <Panel title="Approve in your browser" note={<span className="sign-in-code">{account.userCode}</span>}>
          <PanelButton label="Open again" onClick={onSignIn} />
          <PanelButton label="Cancel" onClick={onCancelSignIn} />
        </Panel>
      )
  }
}

function Panel({ title, note, children }: { title: string; note: ReactNode; children?: ReactNode }) {
  return (
    <section className="sign-in">
      <img className="sign-in-logo" src="/icon.png" alt="" />
      <span className="sign-in-text" aria-live="polite">
        <h1 className="sign-in-title">{title}</h1>
        <span className="sign-in-note">{note}</span>
      </span>
      <span className="sign-in-buttons">{children}</span>
    </section>
  )
}

function PanelButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="text-button" onClick={onClick}>
      {label}
    </button>
  )
}
