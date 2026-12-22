import type { MatchDetailContract, MatchInsights, SummaryPlayer } from '@brawltome/contracts'
import { DownloadMinimalistic } from '@solar-icons/react'
import { Link } from '@tanstack/react-router'
import { WipBadge } from '../../../page-stage'
import { smallCaps } from '../../../player/player-styles'
import { LegendMark } from '../../LegendMark'
import { queueName } from '../../queue-name'
import type { MatchStory, StorySide } from '../match-story'
import { scoreOf } from './score'

type MatchHeaderProps = {
  match: MatchDetailContract
  insights: MatchInsights
  story: MatchStory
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

// where and how it was played, as a player's name and legend are shown
function Place({ insights }: { insights: MatchInsights }) {
  return (
    <span className="min-w-0 leading-tight lg:text-right">
      <span className="block truncate font-bold text-strong">{insights.summary.mapName}</span>
      <span className="block truncate text-[0.8125rem] text-soft">{queueName(insights)}</span>
    </span>
  )
}

function DownloadLink({ match }: { match: MatchDetailContract }) {
  return (
    <a
      href={`/match/${match.id}/replay`}
      download={match.replay.fileName}
      aria-label="Download the replay"
      title="Download the replay"
      className="flex size-9 shrink-0 items-center justify-center rounded-md bg-raised text-strong transition-[background-color] duration-150 hover:bg-white/[0.16] max-lg:size-11"
    >
      <DownloadMinimalistic className="size-5" aria-hidden />
    </a>
  )
}

// who won, who played and where, in one line over the replay
export function MatchHeader({ match, insights, story }: MatchHeaderProps) {
  const [winners, losers] = story.sides

  return (
    <header className="lg:@container">
      <div className="flex min-h-16 items-center gap-6 px-6 py-2 max-lg:flex-wrap max-lg:gap-x-5 max-lg:gap-y-2 max-lg:px-4 max-lg:pt-0">
        {winners ? <Side side={winners} /> : null}
        <Score story={story} />
        {losers ? <Side side={losers} /> : null}
        <div className="flex min-w-min flex-1 items-center justify-end gap-4 max-lg:basis-full max-lg:justify-start">
          <WipBadge isSmall />
          <Place insights={insights} />
          <span className="max-lg:ml-auto">{match.replay.available ? <DownloadLink match={match} /> : null}</span>
        </div>
      </div>
    </header>
  )
}
