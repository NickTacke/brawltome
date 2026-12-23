import { useEffect } from 'react'
import { railAccount } from '../rail/use-rail-account'
import { ThemePicker } from '../theme/ThemePicker'
import { AccountHead } from './AccountHead'
import { ApiKeys } from './ApiKeys'
import type { AccountPage } from './account-model'
import { pageStyle, sectionTitleStyle } from './account-styles'
import { OwnPlayer } from './OwnPlayer'
import { PinnedPlayers } from './PinnedPlayers'
import { usePins } from './use-pins'
import { useReloadWhilePending } from './use-reload-while-pending'

type SignedInPageProps = { page: Extract<AccountPage, { kind: 'signedIn' }>; errorMessage: string | null }

export function SignedInPage({ page, errorMessage }: SignedInPageProps) {
  const verifiedId = page.verification.status === 'verified' ? page.verification.player.brawlhallaId : null
  const { pins, isBusy, hasFailed, move, unpin } = usePins(page, verifiedId)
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
        <OwnPlayer verification={page.verification} verifySteamUrl={page.verifySteamUrl} />
        <PinnedPlayers pins={pins} isBusy={isBusy} onMove={move} onUnpin={unpin} />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-8 xl:grid-cols-2">
          <ApiKeys state={page.apiState} />
          <section>
            <h2 className={`flex h-11 items-center ${sectionTitleStyle}`}>Theme</h2>
            <div className="mt-3">
              <ThemePicker tilesStyle="grid-cols-2 sm:grid-cols-4 xl:grid-cols-3 2xl:grid-cols-4" />
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
