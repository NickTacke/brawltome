import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { PlayerLink } from '../guild/PlayerLink'
import { bestRating, formatGrouped, rankBanner, tierColour, tierName } from '../player/player-format'
import type { Placed } from '../player/side-summary'
import { regionOption } from '../regions'
import { rowLinkStyle } from '../table-styles'
import type { Verification } from './account-model'
import { playerLabel } from './account-model'
import { buttonStyle } from './account-styles'

type VerifiedState = Extract<Verification, { status: 'verified' }>
type OpenStatus = Exclude<Verification['status'], 'verified'>

const blockStyle = 'relative flex items-center gap-5 border-t border-line/50 py-6 sm:gap-7 md:py-7'
const nameStyle = 'text-2xl leading-tight font-bold tracking-tight text-strong sm:text-[2.25rem]'

function Portrait({ legendKey }: { legendKey: string | null }) {
  return (
    <img
      src={legendAvatarUrl(legendKey)}
      alt=""
      className="size-20 shrink-0 rounded-lg bg-raised object-cover object-top sm:size-32"
    />
  )
}

function Rank({ place, area }: { place: number | null | undefined; area: string }) {
  if (!place) {
    return null
  }

  return (
    <span className="whitespace-nowrap">
      <span className="font-semibold text-text">#{formatGrouped(place)}</span> {area}
    </span>
  )
}

function Standing({ standing }: { standing: Placed }) {
  const peak = bestRating(standing.rating, standing.peakRating)

  return (
    <div className="mt-1.5 flex flex-wrap items-baseline gap-x-5 gap-y-1 numeric text-soft sm:mt-2.5">
      <span className="whitespace-nowrap">
        <span className="text-xl font-bold text-strong sm:text-2xl">{standing.rating}</span>
        <span className="mx-1.5 text-soft/40">/</span>
        {peak}
      </span>
      <span className="font-semibold" style={{ color: tierColour(standing.tier) }}>
        {tierName(standing.tier)}
      </span>
      {standing.region && <Rank place={standing.regionRank} area={standing.region} />}
      <Rank place={standing.globalRank} area="Global" />
    </div>
  )
}

function LinkedPlayer({ player, standing }: Pick<VerifiedState, 'player' | 'standing'>) {
  return (
    <section className={`group ${blockStyle}`}>
      <Portrait legendKey={player.legendNameKey} />
      <div className="min-w-0 flex-1">
        <h2 className="flex items-center gap-3">
          <PlayerLink
            playerId={player.brawlhallaId}
            className={`truncate transition-colors group-hover:text-primary ${nameStyle} ${rowLinkStyle}`}
          >
            {playerLabel(player)}
          </PlayerLink>
          {regionOption(player.region)?.flag}
        </h2>
        {standing ? (
          <Standing standing={standing} />
        ) : (
          <div className="mt-2 text-soft">No ranked games this season</div>
        )}
      </div>
      {standing && (
        <img src={rankBanner(standing.tier)} alt="" className="h-20 shrink-0 object-contain max-sm:hidden sm:h-32" />
      )}
    </section>
  )
}

const failedNotes: Record<Exclude<OpenStatus, 'unverified' | 'pending'>, string> = {
  stalled: "Steam didn't answer",
  failed: 'No Brawlhalla on that Steam account',
  conflict: 'Already linked to another BrawlTome account',
}

function linkNote(status: OpenStatus): ReactNode {
  if (status === 'unverified') {
    return null
  }

  if (status === 'pending') {
    return <div className="mt-1.5 text-soft">Checking with Steam…</div>
  }

  return <div className="mt-1.5 text-red-400">{failedNotes[status]}</div>
}

function UnlinkedPlayer({ status, verifySteamUrl }: { status: OpenStatus; verifySteamUrl: string }) {
  return (
    <section className={`${blockStyle} max-sm:flex-wrap`}>
      <Portrait legendKey={null} />
      <div className="min-w-0 flex-1">
        <h2 className={nameStyle}>Your player</h2>
        {linkNote(status)}
      </div>
      {status !== 'pending' && (
        // steam verification runs on the api, like sign-in
        <a href={verifySteamUrl} className={`${buttonStyle} max-sm:w-full`}>
          {status === 'unverified' ? 'Link with Steam' : 'Try again'}
        </a>
      )}
    </section>
  )
}

export function OwnPlayer({ verification, verifySteamUrl }: { verification: Verification; verifySteamUrl: string }) {
  if (verification.status === 'verified') {
    return <LinkedPlayer player={verification.player} standing={verification.standing} />
  }

  return <UnlinkedPlayer status={verification.status} verifySteamUrl={verifySteamUrl} />
}
