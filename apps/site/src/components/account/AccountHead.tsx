import { legendAvatarUrl } from '../guild/legend-avatar-url'
import type { SignedInAccount } from './account-model'
import { buttonStyle } from './account-styles'
import { useSignOut } from './use-sign-out'

export function AccountHead({ account }: { account: SignedInAccount }) {
  const { signOut, isSigningOut, hasFailed } = useSignOut()

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 pb-5">
      <h1 className="text-3xl font-bold tracking-tight text-strong max-sm:w-full sm:text-5xl">Account</h1>
      <div className="flex min-w-0 items-center gap-3 max-sm:w-full">
        <img
          src={account.avatarUrl ?? legendAvatarUrl(null)}
          alt=""
          className="size-8 shrink-0 rounded-full bg-raised object-cover object-top"
        />
        <span className="min-w-0 truncate font-semibold text-strong max-sm:flex-1">{account.displayName}</span>
        <button
          type="button"
          disabled={isSigningOut}
          onClick={() => void signOut()}
          className={`${buttonStyle} sm:ml-2`}
        >
          <span aria-live="polite">{hasFailed ? 'Try again' : 'Sign out'}</span>
        </button>
      </div>
    </header>
  )
}
