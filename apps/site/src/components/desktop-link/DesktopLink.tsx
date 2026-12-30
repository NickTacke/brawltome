import type { AnyRouter } from '@tanstack/react-router'
import { useRouter } from '@tanstack/react-router'
import { approveDesktopLink, denyDesktopLink } from '../../server/desktop-link'
import { leaveAccount } from '../account/leave-account'
import { SignedOutPanel } from '../account/SignedOutPanel'
import { railAccount } from '../rail/use-rail-account'
import { AnswerLink } from './AnswerLink'
import type { DesktopLinkPage } from './desktop-link-model'
import { LinkResultPanel } from './LinkResultPanel'

// the visitor signed out, or in to another account, which the rail shows then
async function followSession(router: AnyRouter): Promise<void> {
  await leaveAccount(router)
  await railAccount.reload()
}

export function DesktopLink({ page }: { page: DesktopLinkPage }) {
  const router = useRouter()

  if (page.kind === 'signedOut') {
    return <SignedOutPanel detail="Then approve the Windows app." signInUrl={page.signInUrl} errorMessage={null} />
  }

  if (page.kind !== 'waiting') {
    return <LinkResultPanel result={page.kind} />
  }

  const { code, account } = page.question

  const ports = {
    approve: () => approveDesktopLink({ data: { code, accountId: account.id } }),
    deny: () => denyDesktopLink({ data: code }),
    leave: () => followSession(router),
  }

  // another code is another question, so nothing of the last answer stays
  return <AnswerLink key={code} question={page.question} ports={ports} />
}
