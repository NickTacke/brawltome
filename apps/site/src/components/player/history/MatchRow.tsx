import { Link } from '@tanstack/react-router'
import type { PointerEvent, ReactNode } from 'react'
import { useState } from 'react'
import { formatClock } from '../../match/match-format'
import type { RowMatch, RowPlayer } from '../../matches/list/match-row-model'
import { isUnranked, queueLabel, shortAgo } from '../../matches/list/match-row-model'
import { legendsOf, namesOf } from '../../matches/list/names'
import { ResultFigure } from '../../matches/list/ResultFigure'
import { resultGround } from '../../matches/list/result-ground'
import { readRootFontSizePx } from '../../root-font-size'
import { formatGrouped } from '../player-format'
import { partnerName } from './chart-lines'
import { LegendFace } from './LegendFace'
import { MatchCard } from './MatchCard'
import type { PlayerMatch } from './player-matches'

const roomForCardRem = 15
const mostFaces = 3

function Faces({ players, className = '' }: { players: RowPlayer[]; className?: string }) {
  return (
    <span className={`flex shrink-0 gap-1 ${className}`}>
      {players.slice(0, mostFaces).map((player) => (
        <LegendFace key={player.slot} player={player} className="size-11 @max-[36rem]:size-9" />
      ))}
    </span>
  )
}

function Words({ title, note, className }: { title: string; note: ReactNode; className: string }) {
  return (
    <span className={`min-w-0 leading-tight ${className}`}>
      <span className="block truncate font-semibold text-strong">{title}</span>
      {note && <span className="mt-0.5 block truncate text-xs text-soft">{note}</span>}
    </span>
  )
}

// a match without a picture keeps its place, so the names after it stay in one line
function MapCell({ match }: { match: RowMatch }) {
  const picture = 'h-11 w-20 shrink-0 rounded-md bg-raised object-cover @max-[40rem]:hidden'

  return (
    <>
      {match.mapPictureUrl ? (
        <img src={match.mapPictureUrl} alt="" loading="lazy" className={picture} />
      ) : (
        <span className={picture} />
      )}
      <span className="min-w-0 flex-1 leading-tight @min-[60rem]:min-w-24 @max-[36rem]:hidden">
        <span className="block truncate text-text">{match.mapName}</span>
        <span className="numeric mt-0.5 block truncate text-xs text-soft">
          {queueLabel(match)} · {formatClock(match.durationMs)}
        </span>
      </span>
    </>
  )
}

type OwnSideProps = Pick<PlayerMatch, 'line' | 'partner'>

// the page's player stands against the score, and is the only one of the side a phone has room for
function OwnSide({ line: { match, lead, followed }, partner }: OwnSideProps) {
  const own = lead.toSorted((left, right) => Number(left === followed) - Number(right === followed))
  const legends = legendsOf(own)

  return (
    <span className="flex min-w-0 items-center gap-3">
      <MapCell match={match} />
      <Words
        title={partner ? `with ${partnerName(partner)}` : legends}
        note={partner ? legends : null}
        className="max-w-[45%] text-right @max-[60rem]:hidden"
      />
      <Faces players={own} className="@max-[36rem]:[&>*:not(:last-child)]:hidden" />
    </span>
  )
}

function OtherSide({ line, ago }: { line: PlayerMatch['line']; ago: string }) {
  const { match, others, leadDamage, otherDamage } = line

  // the map with the queue under it is only there on a wider page
  const note = (
    <>
      {isUnranked(match) && <span className="@min-[36rem]:hidden">Unranked · </span>}
      {legendsOf(others)}
    </>
  )

  return (
    <span className="flex min-w-0 items-center gap-3">
      <Faces players={others} />
      <Words title={namesOf(others)} note={note} className="flex-1" />
      <span className="numeric shrink-0 text-right leading-tight @max-[52rem]:hidden">
        <span className="block font-bold text-strong">
          {formatGrouped(leadDamage)}
          {otherDamage !== null && <span className="font-normal text-soft"> – {formatGrouped(otherDamage)}</span>}
        </span>
        <span className="mt-0.5 block text-xs text-soft">Damage</span>
      </span>
      <span className="numeric w-9 shrink-0 text-right text-sm text-soft">{ago}</span>
    </span>
  )
}

// a match as the matches page tells it, both sides facing each other over the score
export function MatchRow({ match: { line, partner, playedAt }, now }: { match: PlayerMatch; now: Date }) {
  const [isCardBelow, setIsCardBelow] = useState(false)
  const ago = playedAt === null ? '' : shortAgo(new Date(playedAt).toISOString(), now)

  function placeCard({ currentTarget }: PointerEvent<HTMLElement>) {
    setIsCardBelow(currentTarget.getBoundingClientRect().top < roomForCardRem * readRootFontSizePx())
  }

  return (
    <li data-match={line.match.id} className="border-b border-line/40 last:border-b-0">
      <Link
        to="/match/$id"
        params={{ id: line.match.id }}
        // the match opens on the player whose page this is, without a word of it in the address
        state={{ cameFromPlayerId: line.followed?.brawlhallaId ?? undefined }}
        onPointerEnter={placeCard}
        className="group relative -mx-2 grid h-16 grid-cols-[minmax(0,1fr)_5.5rem_minmax(0,1fr)] items-center gap-x-4 rounded-md px-2 transition-colors hover:bg-white/[0.04] focus-visible:-outline-offset-2 active:bg-white/[0.07] @max-[36rem]:grid-cols-[auto_3.75rem_minmax(0,1fr)] @max-[36rem]:gap-x-2.5"
      >
        <OwnSide line={line} partner={partner} />
        <span className={`flex h-full items-center justify-center ${resultGround(line.result)}`}>
          <ResultFigure line={line} size="text-2xl @max-[36rem]:text-xl" />
        </span>
        <OtherSide line={line} ago={ago} />
        <MatchCard line={line} isBelow={isCardBelow} />
      </Link>
    </li>
  )
}
