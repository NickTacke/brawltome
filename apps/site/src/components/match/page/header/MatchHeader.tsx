import type { MatchDetailContract, MatchInsights, SummaryPlayer } from '@brawltome/contracts'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { WipBadge } from '../../../page-stage'
import { smallCaps } from '../../../player/player-styles'
import { LegendMark } from '../../LegendMark'
import { momentClock } from '../../match-format'
import { queueName } from '../../queue-name'
import type { MatchStory, StorySide } from '../match-story'
import { scoreOf } from './score'

type MatchHeaderProps = {
  match: MatchDetailContract
  insights: MatchInsights
  story: MatchStory
  // back to where a mark was pressed, once there is somewhere to go back to
  wayBack: ReactNode
}

function PlayerLink({ player }: { player: SummaryPlayer }) {
  return (
    <Link
      to="/player/$id"
      params={{ id: String(player.brawlhallaId) }}
      className="group flex max-w-full min-w-0 items-center gap-2.5"
    >
      <LegendMark player={player} slot={player.slot} className="size-8 rounded-md" isDecorative />
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-bold text-strong group-hover:underline">{player.name}</span>
        <span className="block truncate text-[0.8125rem] text-soft">{player.legendName}</span>
      </span>
    </Link>
  )
}

function Side({ side }: { side: StorySide }) {
  return (
    <div className="flex min-w-0 items-center gap-5 max-lg:flex-col max-lg:items-start max-lg:gap-1.5 @max-[58rem]:flex-col @max-[58rem]:items-start @max-[58rem]:gap-1.5">
      {side.players.map((player) => (
        <PlayerLink key={player.slot} player={player} />
      ))}
    </div>
  )
}

function Score({ story }: { story: MatchStory }) {
  const score = scoreOf(story)

  if (!score) {
    return <h1 className="text-soft">vs</h1>
  }

  return (
    <h1 className="flex shrink-0 flex-col items-center leading-none">
      <span className={`${smallCaps} text-record-win`}>Won</span>
      <span className="text-2xl font-bold tracking-tight text-strong tabular-nums">
        {score.won}
        <span className="mx-1 text-soft">–</span>
        <span className="text-soft">{score.lost}</span>
      </span>
    </h1>
  )
}

// where it was played, in the room that is left. with too little of it the line wraps out of sight, past the empty
// piece before it
function Facts({ facts }: { facts: string[] }) {
  return (
    <span className="flex h-5 w-0 flex-1 flex-wrap overflow-hidden before:h-5 before:w-px lg:text-right">
      <span className="min-w-36 flex-1 truncate">{facts.join(' · ')}</span>
    </span>
  )
}

// who won, who played and where, in one line over the replay
export function MatchHeader({ match, insights, story, wayBack }: MatchHeaderProps) {
  const [winners, losers] = story.sides
  const facts = [queueName(insights), insights.summary.mapName, momentClock(story.durationMs)]
  // beside the replay the way back comes first, where there is no room for all of it
  const extrasWidth = wayBack ? 'lg:@max-[68rem]:hidden' : ''

  // no container on a phone: older browsers would fix the way back to it instead of to the window
  return (
    <header className="lg:@container">
      <div className="flex min-h-16 items-center gap-6 px-6 py-2 max-lg:flex-wrap max-lg:gap-x-5 max-lg:gap-y-2 max-lg:px-4 max-lg:pt-0">
        {winners ? <Side side={winners} /> : null}
        <Score story={story} />
        {losers ? <Side side={losers} /> : null}
        <div className="flex min-w-min flex-1 items-center justify-end gap-5 text-sm whitespace-nowrap text-soft max-lg:basis-full max-lg:gap-3 max-lg:text-[0.8125rem]">
          {wayBack}
          <span className={`shrink-0 ${extrasWidth}`}>
            <WipBadge isSmall />
          </span>
          <Facts facts={facts} />
          {match.replay.available ? (
            <a
              href={`/match/${match.id}/replay`}
              download={match.replay.fileName}
              className={`shrink-0 font-semibold text-text hover:text-strong hover:underline ${extrasWidth}`}
            >
              Download
            </a>
          ) : null}
        </div>
      </div>
    </header>
  )
}
