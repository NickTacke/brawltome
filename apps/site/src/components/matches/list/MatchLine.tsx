import { Link } from '@tanstack/react-router'
import { formatClock } from '../../match/match-format'
import type { AgoMark } from './ago-marks'
import { BestString } from './BestString'
import { LeadSide, OtherSide } from './LineSides'
import { lineGrid } from './line-grid'
import type { Line } from './line-of'
import { isUnranked, queueLabel } from './match-row-model'
import { legendsOf, namesOf } from './names'
import { ResultFigure } from './ResultFigure'
import { resultGround } from './result-ground'

// in a list of one player's matches their name would stand on every line: alone it is their legend, in a team who
// they played with
function leadWords({ lead }: Line, playerId: number): { title: string; note: string | null } {
  const partners = lead.filter((player) => player.brawlhallaId !== playerId)

  if (partners.length === 0) {
    return { title: legendsOf(lead), note: null }
  }

  return { title: `with ${namesOf(partners)}`, note: legendsOf(lead) }
}

type MapCellProps = Pick<Line, 'match'> & {
  // beside one face there is room for its name on a tablet, and on a laptop the best string takes what the name leaves
  isRoomy?: boolean
}

// a match without a picture keeps its place, so the names after it stay in one line
export function MapCell({ match, isRoomy = false }: MapCellProps) {
  const { mapPictureUrl, mapName, durationMs } = match
  const picture = 'h-9 w-16 shrink-0 rounded-md bg-raised object-cover lg:h-11 lg:w-20'

  return (
    <span
      className={`flex min-w-0 flex-1 items-center gap-2 max-md:hidden lg:gap-3 ${isRoomy ? 'min-[90rem]:flex-none' : 'xl:max-w-full xl:flex-none'}`}
    >
      {mapPictureUrl ? (
        <img src={mapPictureUrl} alt="" loading="lazy" className={picture} />
      ) : (
        <span className={picture} />
      )}
      <span className={`min-w-0 leading-tight ${isRoomy ? '' : 'max-xl:hidden'}`}>
        <span className="block truncate text-text max-xl:text-sm">{mapName}</span>
        <span className="numeric mt-0.5 block truncate text-xs text-soft">
          {queueLabel(match)} · {formatClock(durationMs)}
        </span>
      </span>
    </span>
  )
}

// beside one face a phone has room for a second picture, as large as a partner's face
function PhoneMap({ url }: { url: string | null }) {
  const picture = 'size-8 shrink-0 rounded-md bg-raised object-cover md:hidden'

  return url ? <img src={url} alt="" loading="lazy" className={picture} /> : <span className={picture} />
}

// a tablet held upright needs its width for the names
export function DamageCell({ leadDamage, otherDamage }: Pick<Line, 'leadDamage' | 'otherDamage'>) {
  return (
    <span className="numeric shrink-0 text-right leading-tight max-[50rem]:hidden">
      <span className="block font-bold text-strong">
        {leadDamage}
        {otherDamage === null ? null : <span className="font-normal text-soft"> – {otherDamage}</span>}
      </span>
      <span className="mt-0.5 block text-xs text-soft">Damage</span>
    </span>
  )
}

export const lineHover =
  'group -mx-2 rounded-md px-2 transition-colors hover:bg-white/[0.04] active:bg-white/[0.07] focus-visible:-outline-offset-2'

export const lineLook = `${lineHover} h-16`

// still read out. sr-only would take it out of the flow, and the browser then lets go of the visitor's place whenever
// a line above theirs comes or goes
const unseen = 'opacity-0'

type MatchLineProps = {
  line: Line
  // whose list it stands in
  playerId: number
  // when it was, in a list whose head doesn't say
  mark?: AgoMark
}

// a match on one line, both sides facing each other over the score
export function MatchLine({ line, playerId, mark }: MatchLineProps) {
  const { match, lead, others, view } = line
  const best = line.followed?.bestString
  const isAlone = lead.length === 1
  // a phone has no room for the queue, and only an unranked match has to say so
  const queue = isUnranked(match) ? 'Unranked' : null
  const isOnTablet = queue !== null && !isAlone
  const place = { queue, mapName: match.mapName, length: formatClock(match.durationMs), isOnTablet }
  const otherNames = view.kind === 'versus' ? namesOf(others) : others.map((player) => player.name).join(', ')

  const otherNote = (
    <>
      {isOnTablet ? <span className="xl:hidden">{queue} · </span> : null}
      {legendsOf(others)}
    </>
  )

  return (
    <li data-match={match.id} className="border-b border-line/40 last:border-b-0">
      <Link to="/match/$id" params={{ id: match.id }} className={`${lineLook} ${lineGrid}`}>
        <span className="flex min-w-0 items-center justify-end gap-0.5 md:gap-2 lg:gap-4 min-[105rem]:gap-3">
          <MapCell match={match} isRoomy={isAlone} />
          {isAlone ? <PhoneMap url={match.mapPictureUrl} /> : null}
          {best ? <BestString string={best} isRoomy={isAlone} /> : null}
          <LeadSide players={lead} {...leadWords(line, playerId)} />
        </span>
        <span className={`flex h-full items-center justify-center ${resultGround(line.result)}`}>
          <ResultFigure line={line} />
        </span>
        <span className="flex min-w-0 items-center gap-2.5 md:gap-4 2xl:gap-6">
          <OtherSide players={others} title={otherNames} note={otherNote} place={place} />
          <DamageCell {...line} />
          {mark ? (
            <span
              className={`numeric w-11 shrink-0 text-right text-sm leading-tight text-soft ${mark.isRepeated ? unseen : ''}`}
            >
              {mark.text}
            </span>
          ) : null}
        </span>
      </Link>
    </li>
  )
}
