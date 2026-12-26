import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { PlayerLink } from '../guild/PlayerLink'
import { bestRating, formatGrouped, legendName, rankBanner, tierColour } from '../player/player-format'
import { SplitRecord } from '../player/SplitRecord'
import type { Placed } from '../player/side-summary'
import { regionOption } from '../regions'
import type { TopLegend, Verification } from './account-model'
import { playerLabel } from './account-model'
import { buttonStyle } from './account-styles'

type VerifiedState = Extract<Verification, { status: 'verified' }>
type OpenStatus = Exclude<Verification['status'], 'verified'>

const nameStyle = 'text-2xl leading-tight font-bold tracking-tight text-strong sm:text-3xl'
const portraitStyle = 'size-20 shrink-0 rounded-lg bg-raised object-cover object-top sm:size-32'
const frameStrengthPercent = 50

function Rank({ place, area }: { place: number | null | undefined; area: string }) {
  if (!place) {
    return null
  }

  return (
    <span className="whitespace-nowrap">
      <span className="font-semibold text-strong">#{formatGrouped(place)}</span> {area}
    </span>
  )
}

function Standing({ standing }: { standing: Placed }) {
  return (
    <>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-5 numeric whitespace-nowrap text-soft">
        <span>
          <span className="text-2xl font-bold text-strong">{standing.rating}</span>
          <span className="mx-1.5 text-soft/40">/</span>
          {bestRating(standing.rating, standing.peakRating)}
        </span>
        <span className="flex flex-wrap gap-x-4 text-sm">
          {standing.region && <Rank place={standing.regionRank} area={standing.region} />}
          <Rank place={standing.globalRank} area="Global" />
        </span>
      </div>
      <div className="mt-3 max-sm:hidden">
        <SplitRecord standing={standing} />
      </div>
    </>
  )
}

// framed in the legend's tier like on the player page
function LegendTile({ legend }: { legend: TopLegend }) {
  const frameColour = `color-mix(in srgb, ${tierColour(legend.tier)} ${frameStrengthPercent}%, var(--color-ink))`

  return (
    <li
      title={`${legendName(legend.key)}, ${legend.games} games`}
      className="overflow-hidden rounded-lg p-0.5 pb-0 capitalize"
      style={{ backgroundColor: frameColour }}
    >
      <img
        src={legendAvatarUrl(legend.key)}
        alt={legendName(legend.key)}
        className="block aspect-[4/3] w-full rounded-md bg-raised object-cover object-top"
      />
      <span className="block py-0.5 text-center numeric text-[0.8125rem] leading-tight font-bold text-strong">
        {legend.rating}
      </span>
    </li>
  )
}

type LinkedPlayerProps = Omit<VerifiedState, 'status'> & { onHighlight: (brawlhallaId: number | null) => void }

function LinkedPlayer({ player, standing, onHighlight }: LinkedPlayerProps) {
  return (
    <section
      onMouseEnter={() => onHighlight(player.brawlhallaId)}
      onMouseLeave={() => onHighlight(null)}
      onFocus={() => onHighlight(player.brawlhallaId)}
      onBlur={() => onHighlight(null)}
    >
      <div className="group relative flex min-w-0 items-center gap-5">
        <img src={legendAvatarUrl(player.legendNameKey, player.lastSkinId)} alt="" className={portraitStyle} />
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-3">
            <PlayerLink
              playerId={player.brawlhallaId}
              className={`truncate transition-colors group-hover:text-primary after:absolute after:inset-0 ${nameStyle}`}
            >
              {playerLabel(player)}
            </PlayerLink>
            {regionOption(player.region)?.flag}
          </h2>
          {standing ? <Standing standing={standing} /> : <p className="mt-2 text-soft">No ranked games this season</p>}
        </div>
        {standing && <img src={rankBanner(standing.tier)} alt="" className="h-20 shrink-0 object-contain sm:h-32" />}
      </div>
      {player.topLegends.length > 0 && (
        <ul className="mt-4 grid grid-cols-6 gap-2">
          {player.topLegends.map((legend) => (
            <LegendTile key={legend.key} legend={legend} />
          ))}
        </ul>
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
    <section className="flex items-center gap-5">
      <img src={legendAvatarUrl(null)} alt="" className={portraitStyle} />
      <div className="min-w-0">
        <h2 className={nameStyle}>Your player</h2>
        {linkNote(status)}
        {status !== 'pending' && (
          // steam verification runs on the api, like sign-in
          <a href={verifySteamUrl} className={`mt-3 ${buttonStyle}`}>
            {status === 'unverified' ? 'Link with Steam' : 'Try again'}
          </a>
        )}
      </div>
    </section>
  )
}

type OwnPlayerProps = {
  verification: Verification
  verifySteamUrl: string
  onHighlight: (brawlhallaId: number | null) => void
}

export function OwnPlayer({ verification, verifySteamUrl, onHighlight }: OwnPlayerProps) {
  if (verification.status === 'verified') {
    const { player, standing } = verification

    return <LinkedPlayer player={player} standing={standing} onHighlight={onHighlight} />
  }

  return <UnlinkedPlayer status={verification.status} verifySteamUrl={verifySteamUrl} />
}
