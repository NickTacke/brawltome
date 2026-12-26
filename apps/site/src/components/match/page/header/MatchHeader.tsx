import type { MatchDetailContract, MatchInsights, SummaryPlayer } from '@brawltome/contracts'
import type { ReplayViewerProps } from '@brawltome/replay-viewer'
import { DownloadMinimalistic } from '@solar-icons/react'
import { Link } from '@tanstack/react-router'
import type { CSSProperties } from 'react'
import { ordinalSuffix } from '../../../../lib'
import { WipBadge } from '../../../page-stage'
import { LegendMark } from '../../LegendMark'
import { queueName } from '../../queue-name'
import type { MatchStory, StorySide } from '../match-story'
import { PlayedWhen } from './PlayedWhen'
import { hasStandings, scoreOf } from './score'

type ReplayFile = NonNullable<ReplayViewerProps['replayFile']>

type MatchHeaderProps = {
  match: MatchDetailContract
  insights: MatchInsights
  story: MatchStory
  // for a match whose viewer can't offer it
  replayFile: ReplayFile | undefined
}

// a row to itself, one of two rows where the header is narrow, or its name under its face
type NameLook = 'row' | 'stacked' | 'underFace'

type SideProps = { side: StorySide; isLeft: boolean; look: NameLook }

// three names a side only fit beside where it was played with each name under its face
const crowdedSide = 3

// the header is as high for two rows as for one, so rows are small where they stand over each other. more rows than two
// make it higher
const nameLooks: Record<NameLook, { root: string; face: string; name: string; legend: string }> = {
  row: { root: '', face: '', name: '', legend: '' },
  stacked: {
    root: '',
    face: '@max-[64rem]:size-6',
    name: '@max-[64rem]:text-sm @max-[64rem]:leading-tight',
    legend: '@max-[64rem]:hidden',
  },
  underFace: {
    root: '@min-[56rem]:w-20 @min-[56rem]:flex-col @min-[56rem]:gap-0.5 @min-[56rem]:text-center @min-[64rem]:w-24 @min-[72rem]:w-32',
    face: '@max-[56rem]:size-6 @min-[56rem]:size-8',
    name: '@max-[56rem]:text-sm @min-[56rem]:text-xs @min-[64rem]:text-[0.8125rem]',
    legend: 'hidden',
  },
}

// more sides than this stand in two rows
const mostInRow = 4

// the picture stands on the score's side, so both teams face it. a player without an id has no profile to link to
type PlayerNameProps = { player: SummaryPlayer; isLeft: boolean; look: NameLook }

function PlayerName({ player, isLeft, look }: PlayerNameProps) {
  const { root, face, name, legend } = nameLooks[look]
  const rootLook = `flex max-w-full min-w-0 items-center gap-2.5 ${isLeft ? 'flex-row-reverse text-right sideways:flex-row sideways:text-left' : ''} ${root}`

  const content = (
    <>
      <LegendMark
        player={player}
        slot={player.slot}
        className={`size-9 rounded-md max-lg:size-6 ${face}`}
        isDecorative
      />
      <span className={`max-w-full min-w-0 leading-tight max-lg:text-sm ${name}`}>
        <span className="block truncate font-bold text-strong group-hover:underline">{player.name}</span>
        <span className={`block truncate text-[0.8125rem] text-soft max-lg:hidden ${legend}`}>{player.legendName}</span>
      </span>
    </>
  )

  if (player.brawlhallaId === null) {
    return <div className={rootLook}>{content}</div>
  }

  return (
    <Link to="/player/$id" params={{ id: String(player.brawlhallaId) }} className={`group ${rootLook}`}>
      {content}
    </Link>
  )
}

function Side({ side, isLeft, look }: SideProps) {
  const isUnderFace = look === 'underFace'
  const stacked = `@max-[64rem]:flex-col @max-[64rem]:gap-1.5 ${isLeft ? '@max-[64rem]:items-end' : '@max-[64rem]:items-start'}`
  const narrow = `@max-[56rem]:flex-col @max-[56rem]:gap-1.5 ${isLeft ? '@max-[56rem]:items-end' : '@max-[56rem]:items-start'}`

  return (
    <div
      className={`flex min-w-0 items-center ${isUnderFace ? `gap-3 ${narrow}` : `gap-6 ${stacked}`} max-lg:flex-col max-lg:gap-1.5 ${isLeft ? 'justify-end max-lg:items-end sideways:items-start' : 'max-lg:items-start'}`}
    >
      {side.players.map((player) => (
        <PlayerName key={player.slot} player={player} isLeft={isLeft} look={look} />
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
    <h1 className="flex shrink-0 items-center gap-2.5 px-5 text-[2rem] leading-none font-bold tracking-tight tabular-nums max-lg:gap-2 max-lg:px-4 max-lg:text-xl sideways:px-0 sideways:py-2.5">
      <span className="sr-only">{score.isDraw ? 'Draw' : 'Won'}</span>
      <span className={score.isDraw ? 'text-soft' : 'text-record-win'}>{score.won}</span>
      <span className="h-6 w-px bg-line max-lg:h-4" aria-hidden="true" />
      <span className="text-soft">{score.lost}</span>
    </h1>
  )
}

function lookOf({ sides }: MatchStory): NameLook {
  const most = Math.max(...sides.map(({ players }) => players.length))

  if (most >= crowdedSide) {
    return 'underFace'
  }

  return most > 1 ? 'stacked' : 'row'
}

// two sides face each other over their score
function Versus({ story }: { story: MatchStory }) {
  const [winners, losers] = story.sides
  const look = lookOf(story)

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center sideways:grid-cols-1">
      {winners ? <Side side={winners} isLeft look={look} /> : null}
      <Score story={story} />
      {losers ? <Side side={losers} isLeft={false} look={look} /> : null}
    </div>
  )
}

function Place({ side, isSmall }: { side: StorySide; isSmall: boolean }) {
  return (
    <span
      className={`shrink-0 leading-none font-bold tracking-tight tabular-nums @max-[64rem]:min-w-8 @max-[64rem]:text-xl max-lg:min-w-6 max-lg:text-base ${isSmall ? 'text-xl' : 'text-2xl @min-[84rem]:text-[1.75rem]'} ${side.isWinner ? 'text-record-win' : 'text-soft'}`}
    >
      {side.place}
      <span className="text-[0.5em]">{ordinalSuffix(side.place)}</span>
    </span>
  )
}

// the sides in a row from the first place down, or in two rows when there are many
function Standings({ story }: { story: MatchStory }) {
  const isMany = story.sides.length > mostInRow
  const columns = { '--columns': Math.ceil(story.sides.length / 2) } as CSSProperties

  const wide = isMany
    ? 'grid grid-cols-[repeat(var(--columns),minmax(0,auto))] gap-x-4 gap-y-1.5 @min-[84rem]:gap-x-6'
    : 'flex gap-x-4 @min-[84rem]:gap-x-8'

  return (
    <div className="min-w-0">
      <h1 className="sr-only">Places</h1>
      <ol
        style={columns}
        className={`${wide} items-center justify-center @max-[64rem]:grid @max-[64rem]:grid-cols-2 @max-[64rem]:gap-y-1.5 max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-4 max-lg:gap-y-2 sideways:grid-cols-1`}
      >
        {story.sides.map((side) => (
          <li key={side.side} className="flex min-w-0 items-center gap-2.5">
            <Place side={side} isSmall={isMany} />
            <Side side={side} isLeft={false} look="stacked" />
          </li>
        ))}
      </ol>
    </div>
  )
}

type VenueProps = { match: MatchDetailContract; insights: MatchInsights }

// where, how and when it was played, as a player's name and legend are shown
function Venue({ match, insights }: VenueProps) {
  return (
    <span className="min-w-0 leading-tight">
      <span className="block truncate font-bold text-strong">{insights.summary.mapName}</span>
      <span className="block truncate text-[0.8125rem] text-soft">
        {queueName(insights)}
        <PlayedWhen match={match} />
      </span>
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
      className="flex size-9 shrink-0 items-center justify-center rounded-md bg-raised text-strong transition-[background-color] duration-150 hover:bg-white/[0.16] max-lg:size-11 max-md:sideways:col-start-2 max-md:sideways:row-start-4 max-md:sideways:mt-3 max-md:sideways:ml-4"
    >
      <DownloadMinimalistic className="size-5" aria-hidden />
    </a>
  )
}

// who won and who played, round the score over the middle of the replay, with where it was on the left. on a narrow page
// its parts are the page's own: only where it was stands over the replay, beside the site's menu, and the result under it
export function MatchHeader({ match, insights, story, replayFile }: MatchHeaderProps) {
  return (
    <header className="max-lg:contents lg:@container">
      <div className="grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-x-6 px-6 max-lg:contents lg:grid lg:min-h-18 lg:py-1">
        <div className="min-w-0 max-lg:row-start-1 max-lg:self-center max-lg:pl-4 sideways:col-start-2 sideways:pt-3 sideways:pr-1 max-md:sideways:row-start-2 max-md:sideways:pt-0 sideways:text-balance sideways:**:whitespace-normal">
          <Venue match={match} insights={insights} />
        </div>
        <div className="min-w-0 max-lg:col-span-2 max-lg:row-start-3 max-lg:border-b max-lg:border-line/50 max-lg:px-4 max-lg:pt-2 max-lg:pb-4 sideways:col-span-1 sideways:col-start-2 sideways:row-start-2 max-md:sideways:row-start-3 sideways:border-b-0 sideways:pt-4 sideways:pr-3 sideways:pb-0">
          {hasStandings(story) ? <Standings story={story} /> : <Versus story={story} />}
        </div>
        <div className="flex items-center justify-end gap-3 max-lg:row-start-1 max-lg:h-15 max-lg:justify-between max-lg:pr-16 max-lg:pl-3 sideways:col-start-2 sideways:row-start-3 sideways:h-12 sideways:self-end sideways:pr-3 sideways:pl-4 max-md:sideways:contents">
          {/* beside the site's menu there is room for the badge only, so the download goes under the result */}
          <span className="flex items-center max-md:sideways:col-start-2 max-md:sideways:row-start-1 max-md:sideways:h-19 max-md:sideways:pt-5 max-md:sideways:pl-4">
            <WipBadge isBesideButton />
          </span>
          {replayFile ? <DownloadLink file={replayFile} /> : null}
        </div>
      </div>
    </header>
  )
}
