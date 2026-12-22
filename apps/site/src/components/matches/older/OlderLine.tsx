import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import type { AgoMark } from '../list/ago-marks'
import { Faces } from '../list/Faces'
import { OtherSide } from '../list/LineSides'
import { wideColumns } from '../list/line-grid'
import { lineOf } from '../list/line-of'
import { DamageCell, lineLook, MapCell } from '../list/MatchLine'
import type { RowPlayer } from '../list/match-row-model'
import { ResultFigure } from '../list/ResultFigure'
import type { OlderMatch } from '../matches-model'
import { freeForAllWord, wordsOf } from './older-words'

// both wings are equally wide on a phone too, as the names on either side are all that tells such matches apart. the
// narrowest phones give up some of the score's room, for two faces beside a patch
const olderGrid = `grid grid-cols-[minmax(0,1fr)_3.75rem_minmax(0,1fr)] items-center gap-x-2.5 max-[22rem]:grid-cols-[minmax(0,1fr)_3rem_minmax(0,1fr)] max-[22rem]:gap-x-1.5 ${wideColumns}`

// from this many faces on, the damage has no room beside them below the widest layout
const crowdSize = 7

type SideProps = { players: RowPlayer[]; title: string }

// a phone has no room for names beside faces on both sides, so they stand under them
function PhoneSide({ players, title, isLead, patch }: SideProps & { isLead: boolean; patch?: ReactNode }) {
  return (
    <span className={`flex min-w-0 flex-1 flex-col gap-1 md:hidden ${isLead ? 'items-end' : ''}`}>
      <span className="flex w-full items-center gap-2 max-[22rem]:gap-1">
        <span className={`@container flex min-w-0 flex-1 ${isLead ? 'justify-end' : ''}`}>
          <Faces players={players} />
        </span>
        {patch}
      </span>
      <span className="max-w-full truncate text-xs leading-none font-semibold text-strong">{title}</span>
    </span>
  )
}

// the winners, against the score. no best string stands before them, so they get the room two long names need
function WideLead({ players, title, note }: SideProps & { note: string }) {
  return (
    <span className="flex min-w-0 flex-row-reverse items-center gap-2.5 text-right max-md:hidden lg:gap-3">
      <Faces players={players} />
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-semibold text-strong">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-soft">{note}</span>
      </span>
    </span>
  )
}

type OlderLineProps = { match: OlderMatch; mark: AgoMark | undefined }

// a match whose file doesn't say who the uploader was: both sides by name, and how it ended for neither
export function OlderLine({ match, mark }: OlderLineProps) {
  const line = lineOf(match, null)
  const { lead, others } = line
  const leadWords = wordsOf(match, lead)
  const otherWords = wordsOf(match, others)
  const patchLook = `numeric shrink-0 text-right text-sm whitespace-nowrap text-soft max-[22rem]:text-xs ${mark?.isRepeated ? 'opacity-0' : ''}`

  return (
    <li data-match={match.id} className="border-b border-line/40 last:border-b-0">
      {/* opening a match has its art drawn, so a hover must not */}
      <Link to="/match/$id" params={{ id: match.id }} preload={false} className={`${lineLook} ${olderGrid}`}>
        <span className="flex min-w-0 items-center justify-end gap-4 min-[105rem]:gap-3">
          {/* two long names would take the picture's room */}
          <span className="flex min-w-16 flex-1 max-md:hidden lg:min-w-20">
            <MapCell match={match} />
          </span>
          <PhoneSide players={lead} title={leadWords.title} isLead />
          <WideLead players={lead} {...leadWords} />
        </span>
        <span className="flex h-full items-center justify-center bg-raised">
          <ResultFigure line={line} word={freeForAllWord(match)} />
        </span>
        <span className="flex min-w-0 items-center gap-2.5 md:gap-4 2xl:gap-6">
          <PhoneSide
            players={others}
            title={otherWords.title}
            isLead={false}
            patch={<span className={patchLook}>{match.patch}</span>}
          />
          <span className="contents max-md:hidden">
            <OtherSide players={others} {...otherWords} />
          </span>
          <span className={others.length < crowdSize ? 'contents' : 'contents max-2xl:hidden'}>
            <DamageCell {...line} />
          </span>
          <span className={`w-[5.5rem] max-md:hidden ${patchLook}`}>{mark?.text}</span>
        </span>
      </Link>
    </li>
  )
}
