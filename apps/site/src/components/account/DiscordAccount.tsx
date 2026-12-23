import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { formatDay } from '../../lib'
import { signOutAccount } from '../../server/account'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { railAccount } from '../rail/use-rail-account'
import type { SignedInAccount } from './account-model'

export function useSignOut() {
  const router = useRouter()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)

  async function signOut() {
    setIsSigningOut(true)
    setHasFailed(false)

    const answer = await signOutAccount().catch(() => ({ kind: 'failed' }) as const)

    setIsSigningOut(false)

    if (answer.kind === 'failed') {
      setHasFailed(true)

      return
    }

    railAccount.showSignedOut()
    await router.invalidate()
  }

  return { signOut, isSigningOut, hasFailed }
}

export function DiscordAccount({ account }: { account: SignedInAccount }) {
  const { signOut, isSigningOut, hasFailed } = useSignOut()

  return (
    <section>
      <div className="flex items-center gap-3">
        <img
          src={account.avatarUrl ?? legendAvatarUrl(null)}
          alt=""
          className="size-10 shrink-0 rounded-full bg-raised object-cover object-top"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-strong">{account.displayName}</div>
          <div className="text-sm text-soft">Discord, since {formatDay(account.createdAt)}</div>
        </div>
        <button
          type="button"
          disabled={isSigningOut}
          onClick={() => void signOut()}
          className="shrink-0 text-sm font-semibold text-soft transition-colors hover:text-strong disabled:opacity-50"
        >
          Sign out
        </button>
      </div>
      {hasFailed && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-400">
          Couldn't sign you out. Please try again.
        </p>
      )}
    </section>
  )
}
