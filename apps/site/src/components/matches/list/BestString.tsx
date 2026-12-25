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

function MoreMoves({ count, className = '' }: { count: number; className?: string }) {
  return count > 0 ? <span className={`text-[0.8125rem] font-semibold text-soft ${className}`}>+{count}</span> : null
}

// the last chip has room in the widest layout only
const widest = 'max-[105rem]:hidden'

type BestStringProps = {
  string: ListString
  // beside one face there is room for two moves from a laptop on, beside two only in the widest layout
  isRoomy: boolean
}

// the player's hardest string as the match page's chips, ending against their side
export function BestString({ string, isRoomy }: BestStringProps) {
  const moveCount = string.moves.length

  return (
    <span className={`shrink-0 text-right leading-tight ${isRoomy ? 'max-[90rem]:hidden' : widest}`}>
      <span className="flex items-center justify-end gap-1">
        {placedMoves(string).map(({ code, weapon, place, isNewWeapon }, index) => (
          <span
            key={place}
            className={`flex h-6 items-center gap-1 bg-white/[0.09] px-1.5 text-[0.8125rem] leading-none font-semibold text-strong ${index === shownMoves - 1 ? widest : ''}`}
          >
            {isNewWeapon ? <WeaponIcon weapon={weapon} className="size-4" isDecorative /> : null}
            {code}
          </span>
        ))}
        <MoreMoves count={moveCount - shownMoves} className={widest} />
        <MoreMoves count={moveCount - shownMoves + 1} className="min-[105rem]:hidden" />
      </span>
      <span className="numeric mt-1 block text-xs text-soft">Best string · {string.damage}</span>
    </span>
  )
}
