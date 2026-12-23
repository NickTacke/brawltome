import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../../guild/legend-avatar-url'
import type { SignedInAccount, Verification } from '../account-model'
import { useSignOut } from '../DiscordAccount'

export const buttonStyle =
  'inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-control bg-raised px-3.5 text-sm font-semibold whitespace-nowrap text-strong transition-colors hover:bg-line disabled:opacity-50'

export const iconButtonStyle =
  'flex size-8 shrink-0 items-center justify-center rounded-md text-soft transition-colors hover:bg-white/[0.08] hover:text-strong disabled:opacity-25 disabled:hover:bg-transparent'

export const panelStyle = 'divide-y divide-line/60 rounded-xl border border-line/70 bg-raised/30'

export function Panel({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      {title && (
        <div className="mb-3 flex h-9 items-center justify-between">
          <h2 className="font-semibold text-strong">{title}</h2>
          {action}
        </div>
      )}
      <div className={panelStyle}>{children}</div>
    </section>
  )
}

export function Portrait({ legendKey, className }: { legendKey: string | null; className: string }) {
  return (
    <img
      src={legendAvatarUrl(legendKey)}
      alt=""
      className={`shrink-0 bg-raised object-cover object-top ${className}`}
    />
  )
}

export function DiscordAvatar({ account, className }: { account: SignedInAccount; className: string }) {
  return (
    <img
      src={account.avatarUrl ?? legendAvatarUrl(null)}
      alt=""
      className={`shrink-0 rounded-full bg-raised object-cover object-top ${className}`}
    />
  )
}

export function SignOutButton({ className = buttonStyle }: { className?: string }) {
  const { signOut, isSigningOut, hasFailed } = useSignOut()

  return (
    <button type="button" disabled={isSigningOut} onClick={() => void signOut()} className={className}>
      {hasFailed ? 'Try again' : 'Sign out'}
    </button>
  )
}

type OpenStatus = Exclude<Verification['status'], 'verified'>

export const linkNote: Record<OpenStatus, string> = {
  unverified: 'Not linked',
  pending: 'Checking with Steam…',
  stalled: "Steam didn't answer",
  failed: 'No Brawlhalla on that Steam account',
  conflict: 'Already linked to someone else',
}

export function LinkButton({ status, href }: { status: OpenStatus; href: string }) {
  if (status === 'pending') {
    return null
  }

  return (
    <a href={href} className={buttonStyle}>
      {status === 'unverified' ? 'Link with Steam' : 'Try again'}
    </a>
  )
}
