import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { PlayerLink } from '../guild/PlayerLink'
import { bestRating, formatGrouped, legendName, rankBanner, tierColour } from '../player/player-format'
import { RatingChart } from '../player/RatingChart'
import { SplitRecord } from '../player/SplitRecord'
import type { Placed } from '../player/side-summary'
import { regionOption } from '../regions'
import type { TopLegend, Verification } from './account-model'
import { playerLabel } from './account-model'
import { buttonStyle } from './account-styles'

type VerifiedState = Extract<Verification, { status: 'verified' }>
type OpenStatus = Exclude<Verification['status'], 'verified'>

const nameStyle = 'text-2xl leading-tight font-bold tracking-tight text-strong sm:text-[2.25rem]'
const frameStrengthPercent = 50

function Portrait({ legendKey }: { legendKey: string | null }) {
  return (
    <img
      src={legendAvatarUrl(legendKey)}
      alt=""
      className="size-24 shrink-0 rounded-lg bg-raised object-cover object-top sm:size-40"
    />
  )
}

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
  const peak = bestRating(standing.rating, standing.peakRating)

  return (
    <>
      <div className="mt-1 numeric whitespace-nowrap text-soft">
        <span className="text-2xl font-bold text-strong">{standing.rating}</span>
        <span className="mx-1.5 text-soft/40">/</span>
        {peak}
      </div>
      <div className="mt-1 flex gap-4 numeric text-sm text-soft">
        {standing.region && <Rank place={standing.regionRank} area={standing.region} />}
        <Rank place={standing.globalRank} area="Global" />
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
        className="block aspect-square w-full rounded-md bg-raised object-cover object-top"
      />
      <span className="block py-0.5 text-center numeric text-[0.8125rem] leading-tight font-bold text-strong">
        {legend.rating}
      </span>
    </li>
  )
}

function LinkedPlayer({ player, standing, seasonPoints }: Omit<VerifiedState, 'status'>) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-12 gap-y-6 lg:grid-cols-2 xl:grid-cols-[27rem_minmax(0,1fr)_auto] 2xl:grid-cols-[34rem_minmax(0,1fr)_auto]">
      <div className="flex min-w-0 items-center gap-5 sm:gap-7">
        <PlayerLink playerId={player.brawlhallaId} className="shrink-0 transition-[filter] hover:brightness-110">
          <Portrait legendKey={player.legendNameKey} />
        </PlayerLink>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-3">
            <PlayerLink
              playerId={player.brawlhallaId}
              className={`truncate transition-colors hover:text-primary ${nameStyle}`}
            >
              {playerLabel(player)}
            </PlayerLink>
            {regionOption(player.region)?.flag}
          </h2>
          {standing ? <Standing standing={standing} /> : <p className="mt-2 text-soft">No ranked games this season</p>}
        </div>
        {standing && (
          <img src={rankBanner(standing.tier)} alt="" className="h-36 object-contain max-sm:hidden lg:max-2xl:hidden" />
        )}
      </div>
      <div className="min-w-0 max-sm:hidden">
        {seasonPoints.length > 1 && <RatingChart points={seasonPoints} heightClass="h-28" />}
      </div>
      <ul className="grid grid-cols-6 gap-2 lg:col-span-2 lg:grid-cols-[repeat(6,4.25rem)] xl:col-span-1 xl:grid-cols-[repeat(3,4.25rem)]">
        {player.topLegends.map((legend) => (
          <LegendTile key={legend.key} legend={legend} />
        ))}
      </ul>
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
    <section className="flex items-center gap-5 sm:gap-7">
      <Portrait legendKey={null} />
      <div className="min-w-0">
        <h2 className={nameStyle}>Your player</h2>
        {linkNote(status)}
        {status !== 'pending' && (
          // steam verification runs on the api, like sign-in
          <a href={verifySteamUrl} className={`mt-4 ${buttonStyle}`}>
            {status === 'unverified' ? 'Link with Steam' : 'Try again'}
          </a>
        )}
      </div>
    </section>
  )
}

export function OwnPlayer({ verification, verifySteamUrl }: { verification: Verification; verifySteamUrl: string }) {
  if (verification.status === 'verified') {
    const { player, standing, seasonPoints } = verification

    return <LinkedPlayer player={player} standing={standing} seasonPoints={seasonPoints} />
  }

  return <UnlinkedPlayer status={verification.status} verifySteamUrl={verifySteamUrl} />
}
