import { panelGround } from '../overview/panel-look'
import type { DodgeShared } from './DodgeScreen'
import type { DodgeRow } from './dodge-rows'
import { remainderReason } from './dodge-rows'
import { ByMoves, Figure, toldLabel, wordHints } from './ReasonWords'
import type { PressProps } from './use-rested'

type DodgeListRowProps = Pick<DodgeShared, 'players' | 'slot'> & {
  row: DodgeRow
  // the picture and the graph are about it
  isChosen: boolean
  pickProps: PressProps
}

const chosenLook =
  'aria-pressed:bg-raised aria-pressed:outline-2 aria-pressed:-outline-offset-2 aria-pressed:outline-strong/45'

// what is left over steps back until it is looked at
const quietLook = 'opacity-60 hover:opacity-100 focus-visible:opacity-100 aria-pressed:opacity-100'

// a row of the list: all dodges or one reason, with the one thing said about them. pointing at it or pressing it
// chooses it for the picture and the graph
export function DodgeListRow({ row, isChosen, pickProps, players, slot }: DodgeListRowProps) {
  return (
    <button
      type="button"
      data-set={row.name}
      aria-pressed={isChosen}
      aria-label={toldLabel(row)}
      className={`flex min-h-0 min-w-0 cursor-pointer flex-col justify-center gap-0.5 rounded-lg px-3.5 py-1.5 text-left transition-[background-color,opacity] duration-100 hover:bg-raised focus-visible:outline-2 focus-visible:outline-strong ${panelGround} ${chosenLook} ${row.reason === remainderReason ? quietLook : ''}`}
      {...pickProps}
    >
      <span className="flex min-w-0 items-baseline justify-between gap-x-3">
        <span className="leading-5 font-bold whitespace-nowrap text-strong">{row.name}</span>
        <Figure told={row} slot={slot} />
      </span>
      {/* the gap keeps the ring of a face in the hidden second line from showing under the first */}
      <span className="flex h-5 min-w-0 flex-wrap content-start items-center gap-2 overflow-hidden text-[0.8125rem] leading-5 text-soft">
        <span className="whitespace-nowrap" title={wordHints[row.word]}>
          {row.word}
        </span>
        <ByMoves told={row} players={players} />
      </span>
    </button>
  )
}
