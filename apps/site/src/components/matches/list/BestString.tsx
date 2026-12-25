import { weaponImageUrl } from '../../match/modules/weapon-image'
import { insightCode } from '../../match/page/replay/cast-code'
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

// the player's hardest string as the match page's chips, ending against their side
export function BestString({ string }: { string: ListString }) {
  const hidden = string.moves.length - shownMoves

  return (
    <span className="shrink-0 text-right leading-tight max-[105rem]:hidden">
      <span className="flex items-center justify-end gap-1">
        {placedMoves(string).map(({ code, weapon, place, isNewWeapon }) => (
          <span
            key={place}
            className="flex h-6 items-center gap-1 bg-white/[0.09] px-1.5 text-[0.8125rem] leading-none font-semibold text-strong"
          >
            {isNewWeapon ? <img src={weaponImageUrl(weapon)} alt="" className="size-4 object-contain" /> : null}
            {code}
          </span>
        ))}
        {hidden > 0 ? <span className="text-[0.8125rem] font-semibold text-soft">+{hidden}</span> : null}
      </span>
      <span className="numeric mt-1 block text-xs text-soft">Best string · {string.damage}</span>
    </span>
  )
}
