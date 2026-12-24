import type { MatchInsights, SummaryPlayer } from '@brawltome/contracts'
import type { ReplayViewerProps } from '@brawltome/replay-viewer'
import { DownloadMinimalistic } from '@solar-icons/react'
import { Link } from '@tanstack/react-router'
import type { CSSProperties } from 'react'
import { ordinalSuffix } from '../../../../lib'
import { WipBadge } from '../../../page-stage'
import { LegendMark } from '../../LegendMark'
import { isTimed } from '../../places'
import { queueName } from '../../queue-name'
import type { MatchStory, StorySide } from '../match-story'
import { figureOf, scoreOf } from './score'

type ReplayFile = NonNullable<ReplayViewerProps['replayFile']>

type MatchHeaderProps = {
  insights: MatchInsights
  story: MatchStory
  // for a match whose viewer can't offer it
  replayFile: ReplayFile | undefined
}

type SideProps = { side: StorySide; isLeft: boolean }

// three names a side only fit beside where it was played with each name under its face
const crowdedSide = 3

const underFace =
  '@min-[64rem]:w-24 @min-[64rem]:flex-col @min-[64rem]:gap-0.5 @min-[64rem]:text-center @min-[84rem]:w-32'

// more sides than this stand in two rows
const mostInRow = 4

// the picture stands on the score's side, so both teams face it. a player without an id has no profile to link to
type PlayerNameProps = { player: SummaryPlayer; isLeft: boolean; isUnderFace: boolean }

function PlayerName({ player, isLeft, isUnderFace }: PlayerNameProps) {
  const look = `flex max-w-full min-w-0 items-center gap-2.5 ${isLeft ? 'flex-row-reverse text-right' : ''} ${isUnderFace ? underFace : ''}`

  const content = (
    <>
      <LegendMark
        player={player}
        slot={player.slot}
        className={`size-9 rounded-md max-lg:size-8 ${isUnderFace ? '@min-[64rem]:size-8' : ''}`}
        isDecorative
      />
      <span className={`max-w-full min-w-0 leading-tight ${isUnderFace ? '@min-[64rem]:text-[0.8125rem]' : ''}`}>
        <span className="block truncate font-bold text-strong group-hover:underline">{player.name}</span>
        <span className={`block truncate text-[0.8125rem] text-soft ${isUnderFace ? '@min-[64rem]:hidden' : ''}`}>
          {player.legendName}
        </span>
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
  const isCrowded = side.players.length >= crowdedSide

  return (
    <div
      className={`flex min-w-0 items-center ${isCrowded ? 'gap-3' : 'gap-6'} max-lg:flex-col max-lg:gap-1.5 @max-[64rem]:flex-col @max-[64rem]:gap-1.5 ${isLeft ? 'justify-end max-lg:items-end @max-[64rem]:items-end' : 'max-lg:items-start @max-[64rem]:items-start'}`}
    >
      {side.players.map((player) => (
        <PlayerName key={player.slot} player={player} isLeft={isLeft} isUnderFace={isCrowded} />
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
      <span className="sr-only">{score.isDraw ? 'Draw' : 'Won'}</span>
      <span className={score.isDraw ? 'text-soft' : 'text-record-win'}>{score.won}</span>
      <span className="h-6 w-px bg-line max-lg:h-5" aria-hidden="true" />
      <span className="text-soft">{score.lost}</span>
    </h1>
  )
}

// two sides face each other over their score
function Versus({ story }: { story: MatchStory }) {
  const [winners, losers] = story.sides

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center max-lg:col-span-2 max-lg:pr-10">
      {winners ? <Side side={winners} isLeft /> : null}
      <Score story={story} />
      {losers ? <Side side={losers} isLeft={false} /> : null}
    </div>
  )
}

// a place as `1st`, a timed match's points as they are
function Figure({ story, side, isSmall }: { story: MatchStory; side: StorySide; isSmall: boolean }) {
  const figure = figureOf(story, side)
  // one under another, the faces after the figures line up
  const room = isTimed(story) ? '@max-[64rem]:min-w-9 max-lg:min-w-9' : '@max-[64rem]:min-w-8 max-lg:min-w-8'

  return (
    <span
      className={`shrink-0 leading-none font-bold tracking-tight tabular-nums @max-[64rem]:text-xl max-lg:text-xl ${isSmall ? 'text-xl' : 'text-2xl @min-[84rem]:text-[1.75rem]'} ${room} ${side.isWinner ? 'text-record-win' : 'text-soft'}`}
    >
      {figure}
      {isTimed(story) ? null : <span className="text-[0.5em]">{ordinalSuffix(figure)}</span>}
    </span>
  )
}

// more than two sides stand in a row from the first place down, or in two rows when there are many
function Standings({ story }: { story: MatchStory }) {
  const isMany = story.sides.length > mostInRow
  const columns = { '--columns': Math.ceil(story.sides.length / 2) } as CSSProperties

  const wide = isMany
    ? 'grid grid-cols-[repeat(var(--columns),minmax(0,auto))] gap-x-4 gap-y-1.5 @min-[84rem]:gap-x-6'
    : 'flex gap-x-4 @min-[84rem]:gap-x-8'

  return (
    <div className="min-w-0 max-lg:col-span-2 max-lg:pr-10">
      <h1 className="sr-only">{isTimed(story) ? 'Points' : 'Places'}</h1>
      <ol
        style={columns}
        className={`${wide} items-center justify-center @max-[64rem]:grid @max-[64rem]:grid-cols-2 @max-[64rem]:gap-y-1.5 max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-4 max-lg:gap-y-2.5 ${isMany ? '' : 'max-sm:grid-cols-1'}`}
      >
        {story.sides.map((side) => (
          <li key={side.side} className="flex min-w-0 items-center gap-2.5">
            <Figure story={story} side={side} isSmall={isMany} />
            <Side side={side} isLeft={false} />
          </li>
        ))}
      </ol>
    </div>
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
  return (
    <header className="lg:@container">
      <div className="grid min-h-16 items-center gap-x-6 gap-y-3 px-6 py-2 max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:px-4 max-lg:pt-0 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="min-w-0 max-lg:row-start-2">
          <Place insights={insights} />
        </div>
        {story.sides.length > 2 ? <Standings story={story} /> : <Versus story={story} />}
        <div className="flex items-center justify-end gap-3">
          <WipBadge isBesideButton />
          {replayFile ? <DownloadLink file={replayFile} /> : null}
        </div>
      </div>
    </header>
  )
}
