import { useEffect } from 'react'
import { railAccount } from '../rail/use-rail-account'
import { AccountHead } from './AccountHead'
import { ApiKeys } from './ApiKeys'
import type { AccountPage } from './account-model'
import { pageStyle, sheetStyle } from './account-styles'
import { PlayersSheet } from './PlayersSheet'
import { ThemeSheet } from './ThemeSheet'
import { usePins } from './use-pins'
import { useReloadWhilePending } from './use-reload-while-pending'
import { WindowsApp } from './WindowsApp'

type SignedInPageProps = { page: Extract<AccountPage, { kind: 'signedIn' }>; errorMessage: string | null }

export function SignedInPage({ page, errorMessage }: SignedInPageProps) {
  const verifiedId = page.verification.status === 'verified' ? page.verification.player.brawlhallaId : null
  const { pins, hasFailed, ...writes } = usePins(page, verifiedId)
  const alert = hasFailed ? "Couldn't save that change. Try again." : errorMessage

  useReloadWhilePending(page.verification.status === 'pending')

  // the verification poll reloads this page, and the rail has to learn about a newly verified account too
  useEffect(() => {
    void railAccount.followVerification(verifiedId)
  }, [verifiedId])

  return (
    <div className={pageStyle}>
      <AccountHead account={page.account} />
      <div className="divide-y divide-line/50 border-t border-line/50 *:py-6 [&>*:last-child]:pb-0">
        {alert && (
          <p role="alert" className="py-4! font-medium text-red-400">
            {alert}
          </p>
        )}
        <PlayersSheet
          verification={page.verification}
          verifySteamUrl={page.verifySteamUrl}
          pins={pins}
          writes={writes}
        />
        <div className={sheetStyle}>
          <ApiKeys state={page.apiState} />
          <ThemeSheet />
        </div>
        <div className={sheetStyle}>
          <WindowsApp signedInPcs={page.signedInPcs} />
        </div>
      </div>
    </div>
  )
}
