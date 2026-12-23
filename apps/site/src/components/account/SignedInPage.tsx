import { useEffect } from 'react'
import { railAccount } from '../rail/use-rail-account'
import type { AccountPage } from './account-model'
import type { LookName } from './looks/Looks'
import { AccountLook } from './looks/Looks'
import { usePins } from './use-pins'
import { useReloadWhilePending } from './YourAccount'

type SignedInPageProps = {
  page: Extract<AccountPage, { kind: 'signedIn' }>
  errorMessage: string | null
  look: LookName
}

export function SignedInPage({ page, errorMessage, look }: SignedInPageProps) {
  const verifiedId = page.verification.status === 'verified' ? page.verification.player.brawlhallaId : null
  const { pins, isBusy, hasFailed, move, unpin } = usePins(page, verifiedId)
  const alert = hasFailed ? "Couldn't save that change" : errorMessage

  useReloadWhilePending(page.verification.status === 'pending')

  // the verification poll reloads this page, and the rail has to learn about a newly verified account too
  useEffect(() => {
    void railAccount.followVerification(verifiedId)
  }, [verifiedId])

  return (
    <>
      {alert && (
        <p role="alert" className="mb-6 text-center text-sm font-medium text-red-400">
          {alert}
        </p>
      )}
      <AccountLook look={look} page={page} pins={{ pins, isBusy, onMove: move, onUnpin: unpin }} />
    </>
  )
}
