import { useState } from 'react'
import { formatDay } from '../../../lib'
import { PlayerLink } from '../../guild/PlayerLink'
import { formatGrouped, rankBanner, tierName } from '../../player/player-format'
import { regionOption } from '../../regions'
import type { AccountPage } from '../account-model'
import { playerLabel } from '../account-model'
import { Keys } from './Keys'
import type { PinsProps } from './Pins'
import { PinFaces, PinRows } from './Pins'
import { buttonStyle, DiscordAvatar, LinkButton, linkNote, Panel, Portrait, SignOutButton } from './parts'
import { Themes } from './Themes'

type LookProps = { page: Extract<AccountPage, { kind: 'signedIn' }>; pins: PinsProps }

function ProfileRows({ page }: { page: LookProps['page'] }) {
  const { verification, account } = page

  return (
    <>
      <div className="flex min-h-[4.5rem] items-center gap-4 px-4 py-3">
        <DiscordAvatar account={account} className="size-11" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-strong">{account.displayName}</div>
          <div className="text-sm text-soft">Discord</div>
        </div>
        <SignOutButton />
      </div>
      <div className="flex min-h-[4.5rem] items-center gap-4 px-4 py-3">
        {verification.status === 'verified' ? (
          <>
            <Portrait legendKey={verification.player.legendNameKey} className="size-11 rounded-lg" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-strong">{playerLabel(verification.player)}</div>
              <div className="text-sm text-soft">Brawlhalla</div>
            </div>
            <PlayerLink playerId={verification.player.brawlhallaId} className={buttonStyle}>
              View player
            </PlayerLink>
          </>
        ) : (
          <>
            <Portrait legendKey={null} className="size-11 rounded-lg" />
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-strong">Brawlhalla</div>
              <div className="text-sm text-soft">{linkNote[verification.status]}</div>
            </div>
            <LinkButton status={verification.status} href={page.verifySteamUrl} />
          </>
        )}
      </div>
    </>
  )
}

function KeysPanel({ page }: { page: LookProps['page'] }) {
  return (
    <Keys
      state={page.apiState}
      frame={({ action, rows }) => (
        <Panel title="API keys" action={action}>
          {rows}
        </Panel>
      )}
    />
  )
}

// a: one settings column, everything in view
function LookA({ page, pins }: LookProps) {
  return (
    <div className="mx-auto max-w-[44rem] space-y-7">
      <h1 className="text-3xl font-bold tracking-tight text-strong">Account</h1>
      <Panel>
        <ProfileRows page={page} />
      </Panel>
      <Panel title="Pinned players">
        <PinRows {...pins} />
      </Panel>
      <KeysPanel page={page} />
      <section>
        <h2 className="mb-3 flex h-9 items-center font-semibold text-strong">Theme</h2>
        <Themes className="grid-cols-3 sm:grid-cols-7" />
      </section>
    </div>
  )
}

const tabs = ['Profile', 'Pinned players', 'API keys', 'Theme'] as const

// b: a menu beside one section at a time
function LookB({ page, pins }: LookProps) {
  const [tab, setTab] = useState<(typeof tabs)[number]>('Profile')

  return (
    <div className="mx-auto grid max-w-[62rem] grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-6 md:grid-cols-[13rem_minmax(0,1fr)]">
      <nav className="md:pt-0.5">
        <h1 className="mb-4 px-3 text-2xl font-bold tracking-tight text-strong max-md:px-0">Account</h1>
        <ul className="flex gap-1 max-md:-mx-2 max-md:overflow-x-auto md:flex-col">
          {tabs.map((name) => (
            <li key={name}>
              <button
                type="button"
                aria-current={name === tab ? 'page' : undefined}
                onClick={() => setTab(name)}
                className={`flex h-9 w-full items-center justify-between rounded-md px-3 text-[0.9375rem] font-medium whitespace-nowrap transition-colors ${name === tab ? 'bg-raised text-strong' : 'text-soft hover:text-strong'}`}
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-h-[60vh] min-w-0">
        {tab === 'Profile' && (
          <Panel title="Profile">
            <ProfileRows page={page} />
          </Panel>
        )}
        {tab === 'Pinned players' && (
          <Panel title="Pinned players">
            <PinRows {...pins} />
          </Panel>
        )}
        {tab === 'API keys' && <KeysPanel page={page} />}
        {tab === 'Theme' && (
          <section>
            <h2 className="mb-3 flex h-9 items-center font-semibold text-strong">Theme</h2>
            <Themes className="grid-cols-3 sm:grid-cols-4" />
          </section>
        )}
      </div>
    </div>
  )
}

function You({ page }: { page: LookProps['page'] }) {
  const { verification, account } = page
  const isVerified = verification.status === 'verified'
  const player = isVerified ? verification.player : null
  const standing = isVerified ? verification.standing : null

  return (
    <header className="flex flex-wrap items-center gap-x-7 gap-y-5">
      <Portrait legendKey={player?.legendNameKey ?? null} className="size-28 rounded-2xl sm:size-40" />
      <div className="min-w-0 flex-1">
        <h1 className="flex items-center gap-3 text-3xl leading-tight font-bold tracking-tight text-strong sm:text-5xl">
          <span className="truncate">
            {player ? (
              <PlayerLink playerId={player.brawlhallaId} className="transition-colors hover:text-primary">
                {playerLabel(player)}
              </PlayerLink>
            ) : (
              account.displayName
            )}
          </span>
        </h1>
        {player ? (
          <div className="mt-3 flex items-center gap-3 text-lg text-soft">
            {regionOption(player.region)?.flag}
            {standing && (
              <>
                <span className="numeric font-bold text-strong">{formatGrouped(standing.rating)}</span>
                {tierName(standing.tier)}
              </>
            )}
          </div>
        ) : (
          verification.status !== 'verified' && (
            <div className="mt-4 flex items-center gap-4">
              <LinkButton status={verification.status} href={page.verifySteamUrl} />
              {verification.status !== 'unverified' && (
                <span className="text-soft">{linkNote[verification.status]}</span>
              )}
            </div>
          )
        )}
        <div className="mt-4 flex items-center gap-2.5 text-sm text-soft">
          {player && (
            <>
              <DiscordAvatar account={account} className="size-6" />
              <span className="font-medium text-text" title={`Since ${formatDay(account.createdAt)}`}>
                {account.displayName}
              </span>
            </>
          )}
          <SignOutButton className="font-semibold text-soft transition-colors hover:text-strong" />
        </div>
      </div>
      {standing && <img src={rankBanner(standing.tier)} alt="" className="h-44 object-contain max-md:hidden" />}
    </header>
  )
}

// c: you on top, your players as faces, the settings under them
function LookC({ page, pins }: LookProps) {
  return (
    <div className="mx-auto max-w-[72rem] space-y-12">
      <You page={page} />
      {pins.pins.length > 0 && (
        <section>
          <h2 className="mb-4 font-semibold text-strong">Pinned players</h2>
          <PinFaces {...pins} />
        </section>
      )}
      <div className="grid gap-x-10 gap-y-10 lg:grid-cols-2">
        <KeysPanel page={page} />
        <section>
          <h2 className="mb-3 flex h-9 items-center font-semibold text-strong">Theme</h2>
          <Themes className="grid-cols-3 sm:grid-cols-4" />
        </section>
      </div>
    </div>
  )
}

const looks = { a: LookA, b: LookB, c: LookC }

export type LookName = keyof typeof looks

export function AccountLook({ look, ...props }: LookProps & { look: LookName }) {
  const Look = looks[look]

  return <Look {...props} />
}
