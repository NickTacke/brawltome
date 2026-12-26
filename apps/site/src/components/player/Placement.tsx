import type { HomeLadder } from '../../server/home-ladders'
import { countsFromTop, shareText } from '../stats/ladder'
import type { RevealSide } from './HoverReveal'
import { HoverReveal } from './HoverReveal'
import type { LadderShare } from './LadderPlace'
import { LadderCard, ladderShareOf } from './LadderPlace'
import { formatGrouped } from './player-format'
import type { Placed } from './side-summary'

type PlaceProps = { children: string; where: string; whereClass?: string }

export function Place({ children, where, whereClass }: PlaceProps) {
  return (
    <span>
      <span className="font-bold text-strong">{children}</span> <span className={whereClass}>{where}</span>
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

  const text = shareText(share.fromTop)

  if (countsFromTop(share.fromTop)) {
    return <Place where={share.ladder.region}>{text}</Place>
  }

  // the longer text would push the name beside it off a phone
  return (
    <Place where={`in ${share.ladder.region}`} whereClass="max-[420px]:hidden">
      {text}
    </Place>
  )
}

const listed = { '1v1': 'ranked players', '2v2': 'ranked teams', solo2v2: 'solo queue players' }

// the button's name replaces the text in it, so it has to say the places too
function placementLabel({ region, regionRank, globalRank }: Placed, { fromTop, ladder, total }: LadderShare): string {
  const share = `${shareText(fromTop)} of ${formatGrouped(total)} ${listed[ladder.mode]} in ${ladder.region}`
  const regionPlace = regionRank && region ? `#${formatGrouped(regionRank)} ${region}` : null
  const globalPlace = globalRank ? `#${formatGrouped(globalRank)} Global` : null

  return [regionPlace, globalPlace, share].filter(Boolean).join(', ')
}

type PlacementProps = { standing: Placed; homeLadder: HomeLadder | null; cardSide?: RevealSide }

export function Placement({ standing, homeLadder, cardSide = 'beside' }: PlacementProps) {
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
    <HoverReveal label={placementLabel(standing, share)} side={cardSide} trigger={places}>
      <LadderCard rating={standing.rating} share={share} />
    </HoverReveal>
  )
}
