import { Faces } from './Faces'
import { aloneWidth, leadWidth } from './line-grid'
import type { RowPlayer } from './match-row-model'

// two names don't fit beside two faces on a phone, so there they stand under each other instead of over the legends
function StackedNames({ players, place }: { players: RowPlayer[]; place: string | undefined }) {
  return (
    <span className="min-w-0 text-sm leading-tight font-semibold text-strong lg:hidden">
      {players.map((player) => (
        <span key={player.slot} className="block truncate">
          {player.name}
        </span>
      ))}
      {place ? <span className="mt-0.5 block truncate text-xs font-normal text-soft md:hidden">{place}</span> : null}
    </span>
  )
}

type Words = { title: string; note: string | null }

type Place = { mapName: string; length: string }

// a legend is on its face already, so where a phone has one line for both, it says where the match was. how long it
// took wraps out of sight beside a long name
function PlaceLine({ mapName, length }: Place) {
  return (
    <span className="numeric mt-0.5 flex h-4 flex-wrap gap-x-1 overflow-hidden text-xs text-soft md:hidden">
      <span className="max-w-full truncate">{mapName}</span>
      <span>· {length}</span>
    </span>
  )
}

function WordLines({ title, note, place, className }: Words & Pick<OtherSideProps, 'place'> & { className: string }) {
  return (
    <span className={`min-w-0 leading-tight ${className}`}>
      <span className="block truncate font-semibold text-strong">{title}</span>
      {place ? <PlaceLine {...place} /> : null}
      {note ? (
        <span className={`mt-0.5 block truncate text-xs text-soft ${place ? 'max-md:hidden' : ''}`}>{note}</span>
      ) : null}
    </span>
  )
}

type SideProps = Words & { players: RowPlayer[] }

const leadLook = 'ml-auto flex min-w-0 shrink-0 flex-row-reverse items-center gap-2.5 text-right lg:gap-3'

// the player's own side: its faces against the score, its words before them. a phone has room for the faces only
export function LeadSide({ players, title, note }: SideProps) {
  if (players.length === 1) {
    return (
      <span className={`${leadLook} ${aloneWidth}`}>
        <Faces players={players} />
        <WordLines title={title} note={note} className="max-xl:hidden" />
      </span>
    )
  }

  return (
    <span className={`@container ${leadLook} ${leadWidth}`}>
      <Faces players={players} />
      <WordLines title={title} note={note} className="max-md:hidden" />
    </span>
  )
}

type OtherSideProps = SideProps & {
  // where it was played and how long, for a phone, whose line has no cell for it
  place?: Place
}

// beside three faces a phone has room for where it was, if the line says no more
function CrowdPlace({ mapName }: Place) {
  return (
    <span className="line-clamp-2 hidden min-w-0 flex-1 text-xs leading-tight text-soft @min-[11rem]:max-md:[display:-webkit-box]">
      {mapName}
    </span>
  )
}

// more than three faces fill a phone's line by themselves
export function OtherSide({ players, title, note, place }: OtherSideProps) {
  const isPair = players.length === 2
  const isCrowd = players.length > 2
  const wordsFrom = isPair || isCrowd ? 'max-lg:hidden' : ''

  return (
    <span className="@container flex min-w-0 flex-1 items-center gap-2.5 lg:gap-3">
      <Faces players={players} />
      {isPair ? <StackedNames players={players} place={place?.mapName} /> : null}
      {place && players.length === 3 ? <CrowdPlace {...place} /> : null}
      <WordLines title={title} note={note} place={place} className={wordsFrom} />
    </span>
  )
}
