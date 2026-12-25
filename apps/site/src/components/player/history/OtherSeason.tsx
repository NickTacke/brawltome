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

// the scale glides to make room for the other season, which can start out above or below the graph
function depthInside(rating: number, scale: RatingScale): number {
  return Math.min(Math.max(depthOf(rating, scale), 0), 100)
}

// the share of the graph's width a name takes on a phone, where it is widest
const nameShare = 0.28

function reachUnderName(ratings: number[], scale: RatingScale): LineReach {
  const depths = ratings.slice(-Math.ceil(ratings.length * nameShare)).map((rating) => depthInside(rating, scale))

  return { top: Math.min(...depths), bottom: Math.max(...depths) }
}

function Course({ ratings, scale }: { ratings: number[]; scale: RatingScale }) {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full overflow-visible [clip-path:inset(-0.125rem)]"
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
  const depth = depthInside(totals.peak, scale)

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
      <span className="chart-label chart-label-late pointer-events-none absolute inset-0 z-10">
        <PeakLevel line={line} team={team} scale={scale} />
      </span>
    )
  }

  const ratings = ratingsOf(line.points)

  return (
    <span className="chart-label chart-label-late pointer-events-none absolute inset-0 z-10">
      <Course ratings={ratings} scale={scale} />
      <OtherLabel reach={reachUnderName(ratings, scale)} team={otherTeam(line, team)}>
        {line.title}
      </OtherLabel>
    </span>
  )
}
