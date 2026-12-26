import { LegendMark } from '../../LegendMark'
import { slotColour } from '../../match-styles'
import { WeaponIcon } from '../../WeaponIcon'
import type { CellDetail, FilmCell } from './film-cell'

// which of the strip's cells have their moment on, and what pointing at one and pressing it do
export type StripTurn = {
  isLit: (index: number) => boolean
  point: (index: number | null) => void
  press: (index: number) => void
  // false for a cell with nothing to play, and for all of them before the replay is there
  canPlay: (index: number) => boolean
}

// under the floating film the cells stand beside each other and fill its width, under a panel on a phone they are a
// list
export type StripLook = 'beside' | 'under'

// a line like the times of a finding: no box of its own, lit while its moment is on
const cellLook =
  '@container flex min-w-0 flex-1 items-center text-left enabled:cursor-pointer enabled:hover:bg-white/[0.05] data-[active=true]:bg-white/[0.09]'

// more cells than this have no room for words, as the stocks one player took in a long match
const mostWordy = 8

// a face stands beside its words where the cell is wide enough for both, and over them where it is not
const roomyLook = 'flex w-full flex-col items-start gap-2 @[7.5rem]:flex-row @[7.5rem]:items-center @[7.5rem]:gap-2.5'

// the words around a number go where a cell is too narrow for them, and the number stands under its title alone
const wordLook = 'hidden @[4.75rem]:inline'

const tightLook = 'flex w-full flex-col items-center gap-1.5'

const strips = {
  beside: { roomy: 'flex', tight: 'flex' },
  under: { roomy: 'flex flex-col sm:flex-row', tight: 'grid grid-cols-5 sm:flex' },
}

function Detail({ before, figure, after }: CellDetail) {
  return (
    <span className="mt-1 flex items-baseline gap-1 text-sm leading-none whitespace-nowrap text-soft">
      {before ? <span className={wordLook}>{before}</span> : null}
      <span className="numeric text-base leading-none font-bold text-strong">{figure}</span>
      {after ? <span className={wordLook}>{after}</span> : null}
    </span>
  )
}

type CellProps = { cell: FilmCell; slot: number }

// a fact with its words: whose face, which weapon and move, and the number
function RoomyCell({ cell, slot }: CellProps) {
  const { face, weapon, title, detail, share } = cell

  return (
    <span className={roomyLook}>
      {face ? <LegendMark player={face} slot={face.slot} className="size-9 flex-none rounded-md" isDecorative /> : null}
      <span className="w-full min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          {weapon ? <WeaponIcon weapon={weapon} className="size-[1.1rem]" isDecorative /> : null}
          <span className="line-clamp-2 text-base leading-tight font-bold text-strong">{title}</span>
        </span>
        {detail ? <Detail {...detail} /> : null}
        {share === null ? null : (
          <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/10">
            <span className="block h-full" style={{ width: `${share * 100}%`, background: slotColour(slot) }} />
          </span>
        )}
      </span>
    </span>
  )
}

// where there are too many for words, a face and its number
function TightCell({ cell }: CellProps) {
  const { face, title, detail } = cell

  return (
    <span className={tightLook}>
      {face ? <LegendMark player={face} slot={face.slot} className="size-7 rounded-md" isDecorative /> : null}
      <span className="numeric text-sm leading-none font-bold text-strong">{detail?.figure ?? title}</span>
    </span>
  )
}

type FilmStripProps = {
  cells: FilmCell[]
  // whose board it is, for the colour
  slot: number
  turn: StripTurn
  look: StripLook
}

// the facts under the film. pointing at one plays its moment in the film, a press plays it in the replay. the keyboard
// plays all of them from the board itself
export function FilmStrip({ cells, slot, turn, look }: FilmStripProps) {
  const isTight = cells.length > mostWordy
  const Cell = isTight ? TightCell : RoomyCell

  return (
    <div className={`bg-raised ${strips[look][isTight ? 'tight' : 'roomy']}`}>
      {cells.map((cell, index) => (
        <button
          key={cell.key}
          type="button"
          tabIndex={-1}
          disabled={!turn.canPlay(index)}
          data-active={turn.isLit(index)}
          className={`${cellLook} ${isTight ? 'px-1 py-2.5' : 'px-3.5 py-3'}`}
          onPointerEnter={(event) => {
            if (event.pointerType === 'mouse') {
              turn.point(index)
            }
          }}
          onPointerLeave={() => turn.point(null)}
          onClick={() => turn.press(index)}
        >
          <Cell cell={cell} slot={slot} />
        </button>
      ))}
    </div>
  )
}
