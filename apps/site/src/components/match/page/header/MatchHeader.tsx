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
      className="group flex min-w-0 items-center gap-2.5"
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
    <div className="flex min-w-0 items-center gap-5 max-2xl:flex-col max-2xl:items-start max-2xl:gap-1.5">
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

// who won, who played and where, in one line over the replay
export function MatchHeader({ match, insights, story, wayBack }: MatchHeaderProps) {
  const [winners, losers] = story.sides
  const facts = [queueName(insights), insights.summary.mapName, momentClock(story.durationMs)]
  // the way back needs the room on a desktop, and a small one has none to spare
  const factsWidth = wayBack ? 'lg:hidden' : 'lg:max-xl:hidden'
  const extrasWidth = wayBack ? 'lg:max-xl:hidden' : ''

  return (
    <header className="flex min-h-16 items-center gap-6 px-6 py-2 max-xl:gap-4 max-xl:px-4 max-lg:flex-wrap max-lg:gap-x-5 max-lg:gap-y-2 max-lg:pt-0">
      {winners ? <Side side={winners} /> : null}
      <Score story={story} />
      {losers ? <Side side={losers} /> : null}
      <div className="ml-auto flex min-w-0 shrink-[9999] items-center gap-5 text-sm whitespace-nowrap text-soft max-lg:ml-0 max-lg:w-full max-lg:justify-between max-lg:gap-3 max-lg:text-[0.8125rem]">
        {wayBack}
        <span className={extrasWidth}>
          <WipBadge isSmall />
        </span>
        <span className={`min-w-0 truncate max-lg:mr-auto ${factsWidth}`}>{facts.join(' · ')}</span>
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
    </header>
  )
}
