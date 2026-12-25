import { insightCode } from '../../match/page/replay/cast-code'
import { WeaponIcon } from '../../match/WeaponIcon'
import type { RowPlayer } from './match-row-model'

type ListString = NonNullable<RowPlayer['bestString']>

// a longer string is cut here; what it did in all stands under it
const shownMoves = 3

// a string can hold the same move twice, only its place tells them apart
function placedMoves({ moves }: ListString) {
  return moves.slice(0, shownMoves).map(({ move, weapon }, index) => ({
    code: insightCode(move, weapon),
    weapon,
    place: `${index}-${move}`,
    isNewWeapon: weapon !== '' && weapon !== moves[index - 1]?.weapon,
  }))
}

type Room = { second: string; third: string; moreThanOne: string; moreThanTwo: string }

// the string has what the map's name leaves, and shows as many moves as fit there. a change of weapon has an icon, which
// takes room as well
const oneWeapon: Room = {
  second: '@max-[10.5rem]:hidden',
  third: '@max-[14rem]:hidden',
  moreThanOne: 'hidden @max-[10.5rem]:inline',
  moreThanTwo: 'hidden @min-[10.5rem]:@max-[14rem]:inline',
}

const moreWeapons: Room = {
  second: '@max-[11.75rem]:hidden',
  third: '@max-[16.5rem]:hidden',
  moreThanOne: 'hidden @max-[11.75rem]:inline',
  moreThanTwo: 'hidden @min-[11.75rem]:@max-[16.5rem]:inline',
}

function MoreMoves({ count, className }: { count: number; className: string }) {
  return count > 0 ? <span className={`text-[0.8125rem] font-semibold text-soft ${className}`}>+{count}</span> : null
}

type BestStringProps = {
  string: ListString
  // beside one face there is room for it from a laptop on, beside two only in the widest layout
  isRoomy: boolean
}

// the player's hardest string as the match page's chips, ending against their side
export function BestString({ string, isRoomy }: BestStringProps) {
  const moveCount = string.moves.length
  const moves = placedMoves(string)
  const room = moves.filter(({ isNewWeapon }) => isNewWeapon).length > 1 ? moreWeapons : oneWeapon
  const chipLooks = ['', room.second, room.third]

  return (
    <span
      className={`@container min-w-0 flex-1 text-right leading-tight ${isRoomy ? 'max-[90rem]:hidden' : 'max-[105rem]:hidden'}`}
    >
      <span className="block whitespace-nowrap @max-[6.25rem]:hidden">
        <span className="flex items-center justify-end gap-1">
          {moves.map(({ code, weapon, place, isNewWeapon }, index) => (
            <span
              key={place}
              className={`flex h-6 items-center gap-1 bg-white/[0.09] px-1.5 text-[0.8125rem] leading-none font-semibold text-strong ${chipLooks[index]}`}
            >
              {isNewWeapon ? <WeaponIcon weapon={weapon} className="size-4" isDecorative /> : null}
              {code}
            </span>
          ))}
          <MoreMoves count={moveCount - 3} className={room.third} />
          <MoreMoves count={moveCount - 2} className={room.moreThanTwo} />
          <MoreMoves count={moveCount - 1} className={room.moreThanOne} />
        </span>
        <span className="numeric mt-1 block text-xs text-soft">Best string · {string.damage}</span>
      </span>
    </span>
  )
}
