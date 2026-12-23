import { useEffect } from 'react'
import { sectionTitle } from '../player/player-styles'
import { railAccount } from '../rail/use-rail-account'
import { ThemePicker } from '../theme/ThemePicker'
import { ApiKeySection } from './ApiKeySection'
import type { AccountPage } from './account-model'
import { DiscordAccount } from './DiscordAccount'
import { PinnedPlayers } from './PinnedPlayers'
import { usePins } from './use-pins'
import { YourAccount } from './YourAccount'

type SignedInPageProps = { page: Extract<AccountPage, { kind: 'signedIn' }>; errorMessage: string | null }

// the same columns as the player page
const pageStyle =
  'grid gap-x-14 gap-y-6 xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2 xl:grid-cols-[22.5rem_minmax(0,1fr)] 2xl:grid-cols-[25rem_minmax(0,1fr)] ultrawide:w-[min(calc(100vw-3.5625rem-8rem),127.5rem)] ultrawide:grid-cols-[28.75rem_minmax(0,1fr)]'

const sectionsStyle = 'min-w-0 divide-y divide-line/50 [&>*]:py-6 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0'

export function SignedInPage({ page, errorMessage }: SignedInPageProps) {
  const verifiedPlayer = page.verification.status === 'verified' ? page.verification.player : null
  const verifiedId = verifiedPlayer?.brawlhallaId ?? null
  const { pins, isBusy, hasFailed, move, unpin } = usePins(page, verifiedId)

  // the verification poll reloads this page, and the rail has to learn about a newly verified account too
  useEffect(() => {
    void railAccount.followVerification(verifiedId)
  }, [verifiedId])

  return (
    <div className={pageStyle}>
      <aside
        className={`${sectionsStyle} self-start xl:[@media(min-height:710px)]:sticky xl:top-10 max-xl:border-b max-xl:border-line/50 max-xl:pb-6`}
      >
        <YourAccount
          verification={page.verification}
          verifySteamUrl={page.verifySteamUrl}
          errorMessage={errorMessage}
        />
        <DiscordAccount account={page.account} />
      </aside>
      <div className={`${sectionsStyle} xl:border-l xl:border-line/50 xl:pl-14`}>
        <PinnedPlayers pins={pins} isBusy={isBusy} hasFailed={hasFailed} onMove={move} onUnpin={unpin} />
        <ApiKeySection state={page.apiKeyState} />
        <section>
          <h2 className={sectionTitle}>Theme</h2>
          <ThemePicker tilesStyle="grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))]" />
        </section>
      </div>
    </div>
  )
}
