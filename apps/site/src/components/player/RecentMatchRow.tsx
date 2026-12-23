import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import type { Line } from '../matches/list/line-of'
import type { RowPlayer } from '../matches/list/match-row-model'
import { shortAgo } from '../matches/list/match-row-model'
import { namesOf } from '../matches/list/names'
import { ResultFigure } from '../matches/list/ResultFigure'
import { figureWidth, RecentRow, rowLook } from './RecentRow'
import type { RecentMatch } from './recent-matches'

function Face({ player, size }: { player: RowPlayer; size: string }) {
  return (
    <img
      src={legendAvatarUrl(player.legendKey)}
      alt={player.legendName}
      loading="lazy"
      className={`rounded bg-raised object-cover object-top ${size}`}
    />
  )
}

// what the player picked, then what they were up against. a narrow list keeps the pick, the others have their names there
function Faces({ line: { followed, others }, size }: { line: Line; size: string }) {
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      {followed && <Face player={followed} size={size} />}
      {others.length > 0 && (
        <span className="ml-1.5 flex gap-0.5 @max-[19rem]:hidden">
          {others.map((player) => (
            <Face key={player.slot} player={player} size={size} />
          ))}
        </span>
      )}
    </span>
  )
}

function kindOf({ isRanked, isCustom }: Line['match']): string | null {
  if (isRanked) {
    return null
  }

  return isCustom ? 'Custom' : 'Unranked'
}

function noteOf({ line, partnerName, playedAt }: RecentMatch, now: Date): string {
  const parts = [
    playedAt === null ? null : shortAgo(new Date(playedAt).toISOString(), now),
    partnerName ? `with ${partnerName}` : null,
    kindOf(line.match),
    line.match.mapName,
  ]

  return parts.filter((part) => part !== null).join(' · ')
}

type MatchLinkProps = { line: Line; className: string; children: ReactNode }

// opening a match has its art drawn, so a hover must not
function MatchLink({ line, className, children }: MatchLinkProps) {
  return (
    <Link to="/match/$id" params={{ id: line.match.id }} preload={false} className={className}>
      {children}
    </Link>
  )
}

export function RecentMatchRow({ match, now }: { match: RecentMatch; now: Date }) {
  const { line } = match

  return (
    <MatchLink line={line} className={`h-12 ${rowLook}`}>
      <RecentRow
        figure={<ResultFigure line={line} size="text-lg" />}
        title={`vs ${namesOf(line.others)}`}
        note={noteOf(match, now)}
        end={<Faces line={line} size="size-7" />}
      />
    </MatchLink>
  )
}

// one of the games of the run above it, which already says when, and with whom
export function MatchInRun({ match: { line } }: { match: RecentMatch }) {
  return (
    <MatchLink line={line} className={`h-8 ${rowLook}`}>
      <span className={`shrink-0 ${figureWidth}`} />
      <ResultFigure line={line} size="text-sm" />
      <span className="min-w-0 flex-1 truncate text-[0.8125rem] text-text">vs {namesOf(line.others)}</span>
      {/* four names and three faces don't fit on one line */}
      <Faces line={line.others.length > 1 ? { ...line, others: [] } : line} size="size-5" />
    </MatchLink>
  )
}
