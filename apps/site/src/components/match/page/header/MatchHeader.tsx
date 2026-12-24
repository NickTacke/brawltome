import type { MatchInsights, SummaryPlayer } from '@brawltome/contracts'
import type { ReplayViewerProps } from '@brawltome/replay-viewer'
import { DownloadMinimalistic } from '@solar-icons/react'
import { Link } from '@tanstack/react-router'
import { WipBadge } from '../../../page-stage'
import { LegendMark } from '../../LegendMark'
import { queueName } from '../../queue-name'
import type { MatchStory, StorySide } from '../match-story'
import { scoreOf } from './score'

type ReplayFile = NonNullable<ReplayViewerProps['replayFile']>

type MatchHeaderProps = {
  insights: MatchInsights
  story: MatchStory
  // for a match whose viewer can't offer it
  replayFile: ReplayFile | undefined
}

type SideProps = { side: StorySide; isLeft: boolean }

// the picture stands on the score's side, so both teams face it. a player without an id has no profile to link to
function PlayerName({ player, isLeft }: { player: SummaryPlayer; isLeft: boolean }) {
  const look = `flex max-w-full min-w-0 items-center gap-2.5 ${isLeft ? 'flex-row-reverse text-right' : ''}`

  const content = (
    <>
      <LegendMark player={player} slot={player.slot} className="size-9 rounded-md max-lg:size-8" isDecorative />
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-bold text-strong group-hover:underline">{player.name}</span>
        <span className="block truncate text-[0.8125rem] text-soft">{player.legendName}</span>
      </span>
    </>
  )

  if (player.brawlhallaId === null) {
    return <div className={look}>{content}</div>
  }

  return (
    <Link to="/player/$id" params={{ id: String(player.brawlhallaId) }} className={`group ${look}`}>
      {content}
    </Link>
  )
}

function Side({ side, isLeft }: SideProps) {
  return (
    <div
      className={`flex min-w-0 items-center gap-6 max-lg:flex-col max-lg:gap-1.5 @max-[64rem]:flex-col @max-[64rem]:gap-1.5 ${isLeft ? 'justify-end max-lg:items-end @max-[64rem]:items-end' : 'max-lg:items-start @max-[64rem]:items-start'}`}
    >
      {side.players.map((player) => (
        <PlayerName key={player.slot} player={player} isLeft={isLeft} />
      ))}
    </div>
  )
}

function Score({ story }: { story: MatchStory }) {
  const score = scoreOf(story)

  if (!score) {
    return <h1 className="px-5 text-soft">vs</h1>
  }

  return (
    <h1 className="flex shrink-0 items-center gap-2.5 px-5 text-[2rem] leading-none font-bold tracking-tight tabular-nums max-lg:gap-2 max-lg:px-3.5 max-lg:text-2xl">
      <span className="sr-only">Won</span>
      <span className="text-record-win">{score.won}</span>
      <span className="h-6 w-px bg-line max-lg:h-5" aria-hidden="true" />
      <span className="text-soft">{score.lost}</span>
    </h1>
  )
}

// where and how it was played, as a player's name and legend are shown
function Place({ insights }: { insights: MatchInsights }) {
  return (
    <span className="min-w-0 leading-tight">
      <span className="block truncate font-bold text-strong">{insights.summary.mapName}</span>
      <span className="block truncate text-[0.8125rem] text-soft">{queueName(insights)}</span>
    </span>
  )
}

function DownloadLink({ file }: { file: ReplayFile }) {
  return (
    <a
      href={file.href}
      download={file.fileName}
      aria-label="Download the replay"
      title="Download the replay"
      className="flex size-9 shrink-0 items-center justify-center rounded-md bg-raised text-strong transition-[background-color] duration-150 hover:bg-white/[0.16] max-lg:size-11"
    >
      <DownloadMinimalistic className="size-5" aria-hidden />
    </a>
  )
}

// who won and who played, round the score over the middle of the replay, with where it was on the left
export function MatchHeader({ insights, story, replayFile }: MatchHeaderProps) {
  const [winners, losers] = story.sides

  return (
    <header className="lg:@container">
      <div className="grid min-h-16 items-center gap-x-6 gap-y-3 px-6 py-2 max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:px-4 max-lg:pt-0 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="min-w-0 max-lg:row-start-2">
          <Place insights={insights} />
        </div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center max-lg:col-span-2 max-lg:pr-10">
          {winners ? <Side side={winners} isLeft /> : null}
          <Score story={story} />
          {losers ? <Side side={losers} isLeft={false} /> : null}
        </div>
        <div className="flex items-center justify-end gap-3">
          <WipBadge isBesideButton />
          {replayFile ? <DownloadLink file={replayFile} /> : null}
        </div>
      </div>
    </header>
  )
}
