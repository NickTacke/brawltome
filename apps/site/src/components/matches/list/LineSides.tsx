import { legendAvatarUrl } from '../../guild/legend-avatar-url'
import { leadWidth } from './line-grid'
import type { RowPlayer } from './match-row-model'

function Faces({ players }: { players: RowPlayer[] }) {
  return (
    <span className="flex shrink-0 gap-0.5 lg:gap-1">
      {players.map((player) => (
        <img
          key={player.slot}
          src={legendAvatarUrl(player.legendKey)}
          alt={player.legendName}
          className="size-8 rounded-md bg-raised object-cover object-top lg:size-11"
        />
      ))}
    </span>
  )
}

// two names don't fit beside two faces on a phone, so there they stand under each other instead of over the legends
function StackedNames({ players }: { players: RowPlayer[] }) {
  return (
    <span className="min-w-0 text-sm leading-tight font-semibold text-strong lg:hidden">
      {players.map((player) => (
        <span key={player.slot} className="block truncate">
          {player.name}
        </span>
      ))}
    </span>
  )
}

type Words = { title: string; note: string | null }

function WordLines({ title, note, className }: Words & { className: string }) {
  return (
    <span className={`min-w-0 leading-tight ${className}`}>
      <span className="block truncate font-semibold text-strong">{title}</span>
      {note ? <span className="mt-0.5 block truncate text-xs text-soft">{note}</span> : null}
    </span>
  )
}

type SideProps = Words & { players: RowPlayer[] }

// the player's own side: its faces against the score, its words before them. a phone has room for the faces only
export function LeadSide({ players, title, note }: SideProps) {
  return (
    <span className={`flex min-w-0 shrink-0 flex-row-reverse items-center gap-2.5 text-right lg:gap-3 ${leadWidth}`}>
      <Faces players={players} />
      <WordLines title={title} note={note} className="max-md:hidden" />
    </span>
  )
}

// the faces of three opponents fill a phone's line by themselves
export function OtherSide({ players, title, note }: SideProps) {
  const isPair = players.length === 2
  const isCrowd = players.length > 2
  const wordsFrom = isPair || isCrowd ? 'max-lg:hidden' : ''

  return (
    <span className="flex min-w-0 flex-1 items-center gap-2.5 lg:gap-3">
      <Faces players={players} />
      {isPair ? <StackedNames players={players} /> : null}
      <WordLines title={title} note={note} className={wordsFrom} />
    </span>
  )
}
