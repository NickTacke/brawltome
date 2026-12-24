import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import type { HomeLadder, HomeLadders } from '../../server/home-ladders'
import { MobileCollapse } from './MobileCollapse'
import { Placement } from './Placement'
import { formatGrouped, rankBanner, tierName, winPercent, winRateColour } from './player-format'
import { sectionBody, sectionTitle } from './player-styles'
import { RatingAndPeak } from './RatingAndPeak'
import { SplitRecord } from './SplitRecord'
import type { CombinedRecord, FixedTeam, Placed, SoloQueueEntry } from './side-summary'
import { bestTeam, combinedRecord, noStanding, soloQueueStanding, teammateOf } from './side-summary'

type Entry = { key: string; heading: string; name: ReactNode | null; standing: Placed; homeLadder: HomeLadder | null }

function WinRateOf({ wins, games }: { wins: number; games: number }) {
  const percent = winPercent(wins, games)

  return (
    <span className="numeric text-sm whitespace-nowrap text-soft">
      <span className={`font-bold ${winRateColour(percent)}`}>{percent.toFixed(1)}%</span> of {formatGrouped(games)}
    </span>
  )
}

function RowResult({ standing, homeLadder }: Pick<Entry, 'standing' | 'homeLadder'>) {
  if (standing.games === 0) {
    return <p className="text-sm text-soft">No games this season</p>
  }

  return (
    <>
      <Placement standing={standing} homeLadder={homeLadder} cardSide="besideUp" />
      <RatingAndPeak
        standing={standing}
        ratingClass="text-[1.75rem] xl:[@media(max-height:880px)]:text-2xl"
        peakClass="text-base"
        labelClass="max-[420px]:hidden"
      />
      <div className="mt-1">
        <WinRateOf wins={standing.wins} games={standing.games} />
      </div>
    </>
  )
}

function NamedRow({ heading, name, standing, homeLadder }: Omit<Entry, 'key'>) {
  return (
    <div className="relative flex items-center gap-3.5 py-2.5 first:pt-0 last:pb-0 xl:[@media(max-height:880px)]:py-1.5">
      <img
        src={rankBanner(standing.tier)}
        alt=""
        className="h-20 w-14 shrink-0 object-contain xl:[@media(max-height:880px)]:h-16! xl:[@media(max-height:880px)]:w-12! [@media(min-height:960px)]:h-24 [@media(min-height:960px)]:w-[4.25rem]"
      />
      <div className="min-w-0 flex-1">
        {name && <div className="truncate text-xs font-bold text-soft">{heading}</div>}
        <div className="truncate text-lg leading-snug font-bold text-text">{name ?? heading}</div>
        <div className="truncate text-sm font-semibold text-soft">{tierName(standing.tier)}</div>
      </div>
      <div className="shrink-0 text-right">
        <RowResult standing={standing} homeLadder={homeLadder} />
      </div>
    </div>
  )
}

function bestTeamEntry(teams: FixedTeam[], playerId: number, homeLadder: HomeLadder | null): Entry | null {
  const team = bestTeam(teams)

  if (!team) {
    return null
  }

  const partner = teammateOf(team, playerId)

  const name = (
    <Link
      to="/player/$id"
      params={{ id: String(partner.id) }}
      className="inline-block max-w-full truncate align-bottom transition-colors hover:text-primary"
    >
      {partner.name}
    </Link>
  )

  return { key: 'team', heading: 'Best team', name, standing: team, homeLadder }
}

function TeamCounts({ totals }: { totals: CombinedRecord }) {
  return (
    <div className="text-[0.8125rem] whitespace-nowrap text-soft tabular-nums">
      <span className="font-bold text-strong">{formatGrouped(totals.teams)}</span>{' '}
      {totals.teams === 1 ? 'team' : 'teams'} ·{' '}
      <span className="font-bold text-strong">{formatGrouped(totals.games)}</span> games
    </div>
  )
}

type TwoVsTwoProps = {
  teams: FixedTeam[]
  soloQueue: SoloQueueEntry[]
  playerId: number
  homeLadders: Pick<HomeLadders, '2v2' | 'solo2v2'>
}

export function TwoVsTwo({ teams, soloQueue, playerId, homeLadders }: TwoVsTwoProps) {
  const best = bestTeamEntry(teams, playerId, homeLadders['2v2'])
  // solo queue always has a row, like ranked 1v1, so a player who never queued reads as unranked instead of missing
  const solo = soloQueueStanding(soloQueue) ?? noStanding

  const soloEntry: Entry = {
    key: 'solo',
    heading: 'Solo queue',
    name: null,
    standing: solo,
    homeLadder: homeLadders.solo2v2,
  }

  const entries = [best, soloEntry].filter((entry) => entry !== null)

  const totals = combinedRecord(teams)
  const hasTeams = totals.teams > 0

  return (
    <section data-twos>
      <MobileCollapse
        title="Ranked 2v2"
        titleClassName={sectionTitle}
        headerEnd={hasTeams ? <TeamCounts totals={totals} /> : undefined}
      >
        <div className={sectionBody}>
          {hasTeams && (
            <div className="mb-3">
              <SplitRecord standing={totals} />
            </div>
          )}
          <div className="divide-y divide-line/30">
            {entries.map(({ key, ...entry }) => (
              <NamedRow key={key} {...entry} />
            ))}
          </div>
        </div>
      </MobileCollapse>
    </section>
  )
}
