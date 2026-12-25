import type { ReactNode } from 'react'
import { formatGrouped } from '../player-format'
import type { ChartLine, LadderPartner } from './chart-lines'
import { hasGraph, partnerName } from './chart-lines'
import type { RatingScale } from './chart-scale'
import { depthOf } from './chart-scale'
import { sampledPath } from './chart-shape'
import { ratingsOf } from './line-shape'
import type { LineReach } from './OtherLabel'
import { OtherLabel } from './OtherLabel'

type OtherSeasonProps = {
  line: ChartLine
  // whose rating the graph shows in 2v2, as another season can have another best team
  team: LadderPartner | null
  scale: RatingScale
}

// the partner, when it is not the one of the open season
function otherTeam({ partner }: ChartLine, team: LadderPartner | null): string | null {
  return partner && partner.brawlhallaId !== team?.brawlhallaId ? partnerName(partner) : null
}

// the share of the graph's width a name takes on a phone, where it is widest
const nameShare = 0.28
const nameShareWithTeam = 0.5

function reachUnderName(ratings: number[], scale: RatingScale, share: number): LineReach {
  const depths = ratings.slice(-Math.ceil(ratings.length * share)).map((rating) => depthOf(rating, scale))

  return { top: Math.min(...depths), bottom: Math.max(...depths) }
}

type OnceItFitsProps = { ratings: number[]; scale: RatingScale; children: ReactNode }

// the scale glides to make room for the other season, which until then would run out of the graph. it takes the ratings
// as they were read, as the ones along the curve can be rounded to just outside the scale
function OnceItFits({ ratings, scale, children }: OnceItFitsProps) {
  const isInside = Math.max(...ratings) <= scale.high && Math.min(...ratings) >= scale.low

  return (
    <span className={`absolute inset-0 ${isInside ? 'transition-opacity duration-150' : 'opacity-0'}`}>{children}</span>
  )
}

function Course({ ratings, scale }: { ratings: number[]; scale: RatingScale }) {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full overflow-visible"
      aria-hidden="true"
    >
      <path
        d={sampledPath(ratings, (rating) => depthOf(rating, scale))}
        fill="none"
        stroke="var(--color-strong)"
        strokeWidth="0.1875rem"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

// a season without a graph only has its peak to compare with
function PeakLevel({ line, team, scale }: OtherSeasonProps) {
  const { title, totals } = line
  const depth = depthOf(totals.peak, scale)

  return (
    <>
      <span className="absolute inset-x-0 border-t-2 border-strong" style={{ top: `${depth}%` }} />
      <OtherLabel reach={{ top: depth, bottom: depth }} team={otherTeam(line, team)}>
        {`${title} · ${formatGrouped(totals.peak)} peak · no graph`}
      </OtherLabel>
    </>
  )
}

// another season over the one that is open, each from its first game to its last
export function OtherSeason({ line, team, scale }: OtherSeasonProps) {
  if (!hasGraph(line)) {
    return (
      <span className="chart-label pointer-events-none absolute inset-0 z-10">
        <OnceItFits ratings={[line.totals.peak]} scale={scale}>
          <PeakLevel line={line} team={team} scale={scale} />
        </OnceItFits>
      </span>
    )
  }

  const ratings = ratingsOf(line.points)
  const namedTeam = otherTeam(line, team)

  return (
    <span className="chart-label pointer-events-none absolute inset-0 z-10">
      <OnceItFits ratings={line.points.map(({ rating }) => rating)} scale={scale}>
        <Course ratings={ratings} scale={scale} />
        <OtherLabel reach={reachUnderName(ratings, scale, namedTeam ? nameShareWithTeam : nameShare)} team={namedTeam}>
          {line.title}
        </OtherLabel>
      </OnceItFits>
    </span>
  )
}
