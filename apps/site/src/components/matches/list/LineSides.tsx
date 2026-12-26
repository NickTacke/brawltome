import type { ReactNode } from 'react'
import { Faces } from './Faces'
import { aloneWidth, leadWidth } from './line-grid'
import type { RowPlayer } from './match-row-model'

type Place = {
  queue: string | null
  mapName: string
  length: string
  // a tablet's cell for the map has no words beside two faces, so there an unranked match still has to say so
  isOnTablet: boolean
}

// the queue stays whole where the map's name has to give way
function QueueAndMap({ queue, mapName }: Pick<Place, 'queue' | 'mapName'>) {
  return (
    <span className="flex min-w-0 max-w-full">
      {queue ? <span className="shrink-0 whitespace-pre">{queue} · </span> : null}
      <span className="truncate">{mapName}</span>
    </span>
  )
}

// two names don't fit beside two faces on a phone, so there they stand under each other instead of over the legends
function StackedNames({ players, place }: { players: RowPlayer[]; place: Place | undefined }) {
  return (
    <span className="min-w-0 text-sm leading-tight font-semibold text-strong lg:hidden">
      {players.map((player) => (
        <span key={player.slot} className="block truncate">
          {player.name}
        </span>
      ))}
      {place ? (
        <span className={`mt-0.5 block text-xs font-normal text-soft ${place.isOnTablet ? '' : 'md:hidden'}`}>
          <QueueAndMap queue={place.queue} mapName={place.mapName} />
        </span>
      ) : null}
    </span>
  )
}

type Words = { title: string; note: ReactNode }

// a legend is on its face already, so where a phone has one line for both, it says where the match was. how long it
// took wraps out of sight beside a long name
function PlaceLine({ queue, mapName, length }: Place) {
  return (
    <span className="numeric mt-0.5 flex h-4 flex-wrap gap-x-1 overflow-hidden text-xs text-soft md:hidden">
      <QueueAndMap queue={queue} mapName={mapName} />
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
function CrowdPlace({ queue, mapName, isOnTablet }: Place) {
  const mapOnly = '@min-[11rem]:max-md:[display:-webkit-box]'

  // the queue is a short word, which fits a narrower phone too
  const withQueue = isOnTablet
    ? '@min-[10.25rem]:max-lg:[display:-webkit-box]'
    : '@min-[10.25rem]:max-md:[display:-webkit-box]'

  return (
    <span
      className={`line-clamp-2 hidden min-w-0 flex-1 text-xs leading-tight text-soft ${queue ? withQueue : mapOnly}`}
    >
      {queue ? <span className="block">{queue}</span> : null}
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
      {isPair ? <StackedNames players={players} place={place} /> : null}
      {place && players.length === 3 ? <CrowdPlace {...place} /> : null}
      <WordLines title={title} note={note} place={place} className={wordsFrom} />
    </span>
  )
}
