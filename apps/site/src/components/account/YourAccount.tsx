import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { PlayerLink } from '../guild/PlayerLink'
import { Ranked } from '../player/Ranked'
import { regionOption } from '../regions'
import type { Verification } from './account-model'
import { playerLabel } from './account-model'
import { mainButtonStyle } from './account-styles'

// the worker usually checks steam within seconds; past a minute a reload is fine
const pendingCheckEveryMs = 3_000
const longestPendingCheckMs = 60_000

type VerifiedState = Extract<Verification, { status: 'verified' }>
type UnverifiedStatus = Exclude<Verification['status'], 'verified' | 'pending'>

export function useReloadWhilePending(isPending: boolean) {
  const router = useRouter()

  useEffect(() => {
    if (!isPending) {
      return
    }

    const startedAt = Date.now()

    const timer = setInterval(() => {
      if (Date.now() - startedAt > longestPendingCheckMs) {
        clearInterval(timer)

        return
      }

      void router.invalidate()
    }, pendingCheckEveryMs)

    return () => clearInterval(timer)
  }, [isPending, router])
}

function VerifiedPlayer({ player, standing }: Pick<VerifiedState, 'player' | 'standing'>) {
  const name = playerLabel(player)

  return (
    <>
      <section className="flex items-center gap-4">
        <img
          src={legendAvatarUrl(player.legendNameKey)}
          alt=""
          className="size-24 shrink-0 rounded-xl bg-raised object-cover object-top 2xl:size-28"
        />
        <div className="min-w-0">
          <h1 className="leading-[1.15] font-bold tracking-tight text-3xl text-strong [overflow-wrap:anywhere]">
            <PlayerLink playerId={player.brawlhallaId} className="transition-colors hover:text-primary">
              {name}
            </PlayerLink>
          </h1>
          <div className="mt-1.5 flex items-center gap-2 text-sm text-soft">
            {regionOption(player.region)?.flag}
            Verified through Steam
          </div>
        </div>
      </section>
      <Ranked standing={standing ?? undefined} />
    </>
  )
}

const unverifiedText: Record<UnverifiedStatus, string> = {
  unverified: 'Link your Brawlhalla account to see your rank here and yourself first in the sidebar.',
  stalled: "The check with Steam didn't finish.",
  failed: 'Steam found no Brawlhalla account for that Steam account.',
  conflict: 'Another BrawlTome account already linked this Brawlhalla account.',
}

function LinkPlayer({ status, verifySteamUrl }: { status: UnverifiedStatus | 'pending'; verifySteamUrl: string }) {
  return (
    <section>
      <h1 className="text-3xl leading-[1.15] font-bold tracking-tight text-strong">Which player are you?</h1>
      {status === 'pending' ? (
        <p className="mt-2 text-soft">Checking with Steam…</p>
      ) : (
        <>
          <p className="mt-2 text-soft">{unverifiedText[status]}</p>
          {/* steam verification runs on the api, like sign-in */}
          <a href={verifySteamUrl} className={`mt-4 ${mainButtonStyle}`}>
            {status === 'unverified' ? 'Link with Steam' : 'Try again'}
          </a>
        </>
      )}
    </section>
  )
}

type YourAccountProps = { verification: Verification; verifySteamUrl: string; errorMessage: string | null }

export function YourAccount({ verification, verifySteamUrl, errorMessage }: YourAccountProps) {
  useReloadWhilePending(verification.status === 'pending')

  return (
    <>
      {errorMessage && (
        <p role="alert" className="text-sm font-medium text-red-400">
          {errorMessage}
        </p>
      )}
      {verification.status === 'verified' ? (
        <VerifiedPlayer player={verification.player} standing={verification.standing} />
      ) : (
        <LinkPlayer status={verification.status} verifySteamUrl={verifySteamUrl} />
      )}
    </>
  )
}
