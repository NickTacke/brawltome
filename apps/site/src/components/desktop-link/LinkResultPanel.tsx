import { LogoPanel } from '../logo/LogoPanel'
import type { LinkResult } from './desktop-link-model'

const messages: Record<LinkResult, { title: string; detail: string }> = {
  approved: { title: "You're signed in", detail: 'You can go back to the app.' },
  takenByAnother: { title: 'Another account approved this', detail: 'Sign out in the app, then sign in again.' },
  denied: { title: 'Sign-in cancelled', detail: 'You can close this page.' },
  expired: { title: 'This link has expired', detail: 'Click Sign in in the app again.' },
}

export function LinkResultPanel({ result }: { result: LinkResult }) {
  return <LogoPanel {...messages[result]} />
}
