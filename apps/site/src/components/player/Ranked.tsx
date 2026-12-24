import type { HomeLadder } from '../../server/load-player'
import { countsFromTop, shareText } from '../stats/ladder'
import { HoverReveal } from './HoverReveal'
import type { LadderShare } from './LadderPlace'
import { LadderCard, ladderShareOf } from './LadderPlace'
import { bestRating, eloReset, formatGrouped, rankBanner, tierName } from './player-format'
import { sectionBody, sectionTitle, statLabel } from './player-styles'
import { SplitRecord } from './SplitRecord'
import type { Placed, Standing } from './side-summary'
import { noStanding } from './side-summary'

const bigRating =
  'text-[2.25rem] leading-none font-bold tracking-tight text-strong min-[400px]:text-[2.75rem] [@media(min-height:960px)]:text-[3.25rem] md:max-lg:text-[2.25rem]! lg:max-xl:text-[2.75rem]!'

const banner =
  'h-28 w-20 shrink-0 object-contain sm:h-36 sm:w-[6.5rem] md:max-lg:h-24! md:max-lg:w-[4.25rem]! lg:max-xl:h-32! lg:max-xl:w-24! xl:[@media(max-height:880px)]:h-28! xl:[@media(max-height:880px)]:w-20! [@media(min-height:960px)]:h-40 [@media(min-height:960px)]:w-[7.25rem]'

function PeakNote({ standing }: { standing: Standing }) {
  if (standing.games === 0) {
    return null
  }

  const peak = bestRating(standing.rating, standing.peakRating)

  if (standing.rating >= peak) {
    return <span className={`${statLabel} text-soft/70`}>At peak</span>
  }

  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-lg leading-none font-bold text-soft/70 min-[400px]:text-xl">/ {formatGrouped(peak)}</span>
      <span className={`${statLabel} text-soft/70`}>Peak</span>
    </span>
  )
}

function GamesAndReset({ standing }: { standing: Standing }) {
  return (
    <div className="text-[0.8125rem] whitespace-nowrap text-soft tabular-nums">
      <span className="font-bold text-strong">{formatGrouped(standing.games)}</span> games ·{' '}
      <span className="font-bold text-strong">{formatGrouped(eloReset(standing.rating))}</span> after reset
    </div>
  )
}

function Place({ children, where }: { children: string; where: string }) {
  return (
    <span>
      <span className="font-bold text-strong">{children}</span> {where}
    </span>
  )
}

// their share of the region stands in for a place that is past the board
function RegionPlace({ standing, share }: { standing: Placed; share: LadderShare | null }) {
  const { region, regionRank } = standing

  if (regionRank && region) {
    return <Place where={region}>{`#${formatGrouped(regionRank)}`}</Place>
  }

  if (!share) {
    return null
  }

  const where = countsFromTop(share.fromTop) ? share.ladder.region : `in ${share.ladder.region}`

  return <Place where={where}>{shareText(share.fromTop)}</Place>
}

// the button's name replaces the text in it, so it has to say the places too
function placementLabel({ region, regionRank, globalRank }: Placed, { fromTop, ladder, total }: LadderShare): string {
  const share = `${shareText(fromTop)} of ${formatGrouped(total)} ranked players in ${ladder.region}`
  const regionPlace = regionRank && region ? `#${formatGrouped(regionRank)} ${region}` : null
  const globalPlace = globalRank ? `#${formatGrouped(globalRank)} Global` : null

  return [regionPlace, globalPlace, share].filter(Boolean).join(', ')
}

function Placement({ standing, homeLadder }: { standing: Placed; homeLadder: HomeLadder | null }) {
  const { regionRank, globalRank } = standing
  const share = ladderShareOf(standing, homeLadder)

  if (!regionRank && !globalRank && !share) {
    return null
  }

  const places = (
    <span className="flex shrink-0 items-baseline gap-2.5 text-[0.8125rem] whitespace-nowrap text-soft tabular-nums">
      <RegionPlace standing={standing} share={share} />
      {globalRank && <Place where="Global">{`#${formatGrouped(globalRank)}`}</Place>}
    </span>
  )

  if (!share) {
    return places
  }

  return (
    <HoverReveal label={placementLabel(standing, share)} side="beside" trigger={places}>
      <LadderCard rating={standing.rating} share={share} />
    </HoverReveal>
  )
}

type RankedProps = { standing?: Placed; homeLadder?: HomeLadder | null }

export function Ranked({ standing = noStanding, homeLadder = null }: RankedProps) {
  return (
    <section data-ranked>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 className={sectionTitle}>Ranked 1v1</h2>
        {standing.games > 0 && <GamesAndReset standing={standing} />}
      </div>
      <div className={sectionBody}>
        <div className="flex items-center gap-4">
          <img src={rankBanner(standing.tier)} alt="" className={banner} />
          <div className="min-w-0 flex-1">
            <div className="relative flex flex-wrap items-baseline justify-between gap-x-3">
              <div className="truncate font-bold text-text">{tierName(standing.tier)}</div>
              {standing.games > 0 && <Placement {...{ standing, homeLadder }} />}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
              <span className={bigRating}>{formatGrouped(standing.rating)}</span>
              <PeakNote standing={standing} />
            </div>
            <div className="mt-2.5">
              <SplitRecord standing={standing} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
