import { formatDamage } from '../../match-format'
import { slotColour } from '../../match-styles'
import { WeaponIcon } from '../../WeaponIcon'
import { weaponLabel } from '../../weapon-label'
import type { BoardPlayer, DamagePiece } from './board'
import { Mark } from './Mark'
import type { PanelSize } from './panel-look'
import { panelLooks } from './panel-look'

// the bar draws itself once the board comes into the window. where it was there from the start it stands full
const grow =
  'group-data-[seen=waiting]/board:[clip-path:inset(0_100%_0_0)] group-data-[seen=seen]/board:transition-[clip-path] group-data-[seen=seen]/board:duration-500 group-data-[seen=seen]/board:ease-out motion-reduce:group-data-[seen=waiting]/board:[clip-path:none] motion-reduce:group-data-[seen=seen]/board:transition-none [clip-path:inset(0_0_0_0)]'

const pieceLook =
  '@container flex min-w-[3px] basis-0 overflow-hidden transition-[filter] duration-100 hover:brightness-115 data-[open=true]:brightness-125'

// what has no piece of its own is paler, so it reads as what is left. so is a weapon too narrow for its icon. the
// first piece is never pale, as a bar of one small piece is all of a player's damage
function groundOf(slot: number, isFirst: boolean): string {
  return isFirst ? slotColour(slot) : `color-mix(in oklab, ${slotColour(slot)} 45%, var(--color-raised))`
}

type WeaponBarProps = { player: BoardPlayer; mostDamage: number; size: PanelSize }

type PieceProps = { player: BoardPlayer; piece: DamagePiece; size: PanelSize }

// one weapon's part of the damage. its icon and its number show where the piece has the room for them
function Piece({ player, piece, size }: PieceProps) {
  const { slot, player: summary } = player.matchPlayer
  const { weapon, damage } = piece
  const look = panelLooks[size]

  return (
    <Mark
      slot={slot}
      part={{ topic: 'damage', at: player.pieces.indexOf(piece) }}
      label={`${summary.name}, ${weapon === null ? 'everything else' : weaponLabel(weapon)} ${formatDamage(damage)} damage`}
      className={pieceLook}
      style={{ flexGrow: damage, background: groundOf(slot, player.pieces[0] === piece) }}
    >
      {weapon === null ? null : (
        <span
          className="hidden size-full items-center justify-center gap-1.5 @[1.9rem]:flex @[4.75rem]:justify-start @[4.75rem]:pl-2.5"
          style={{ background: slotColour(slot) }}
        >
          <WeaponIcon weapon={weapon} className={`size-4 ${look.barIcon}`} isDecorative />
          <span
            className={`numeric hidden text-sm leading-none font-bold tracking-tight @[4.75rem]:inline text-white ${look.barFigure}`}
          >
            {formatDamage(damage)}
          </span>
        </span>
      )}
    </Mark>
  )
}

// a player's damage as a bar as long as their share of the most on the board, cut by weapon, with the total after it
export function WeaponBar({ player, mostDamage, size }: WeaponBarProps) {
  const { damage, pieces } = player
  const look = panelLooks[size]
  const share = mostDamage > 0 ? damage / mostDamage : 0

  return (
    <div className={`flex h-8 items-center gap-3 [--total-room:8rem] ${look.bar}`}>
      {pieces.length > 0 ? (
        <div
          className={`flex h-full flex-none gap-[3px] overflow-hidden rounded-[5px] ${grow}`}
          style={{ width: `calc((100% - var(--total-room)) * ${share})` }}
        >
          {pieces.map((piece) => (
            <Piece key={piece.weapon ?? 'rest'} player={player} piece={piece} size={size} />
          ))}
        </div>
      ) : null}
      <p className="flex flex-none items-baseline gap-1.5">
        <span
          className={`numeric text-[1.75rem] leading-none font-bold tracking-tight ${look.total} ${pieces.length > 0 ? 'text-strong' : 'text-soft/70'}`}
        >
          {formatDamage(damage)}
        </span>
        <span className={`text-xs text-soft ${look.word}`}>damage</span>
      </p>
    </div>
  )
}
