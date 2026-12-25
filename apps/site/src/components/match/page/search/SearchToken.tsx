import type { SummaryPlayer } from '@brawltome/contracts'
import { keepFieldFocus } from '../../../search/keep-field-focus'
import { LegendMark } from '../../LegendMark'
import { weaponImageUrl } from '../../modules/weapon-image'
import { weaponIconName } from '../../weapon-icon'
import type { SearchOption } from './search-option'

type SearchTokenProps = { option: SearchOption; players: SummaryPlayer[]; onRemove: () => void }

// something that is picked, in the field
export function SearchToken({ option, players, onRemove }: SearchTokenProps) {
  const player = players.find(({ slot }) => slot === option.slot)

  return (
    <span className="flex h-6 min-w-0 shrink-0 items-center gap-1 rounded bg-white/[0.14] pl-1.5 text-[0.8125rem] leading-none font-semibold text-strong">
      {option.weapon && weaponIconName(option.weapon) ? (
        <img src={weaponImageUrl(option.weapon)} alt="" className="size-4 object-contain" />
      ) : null}
      {player ? <LegendMark player={player} slot={player.slot} className="size-4 rounded-sm" isDecorative /> : null}
      <span className="max-w-28 truncate py-1">{option.label}</span>
      <button
        type="button"
        aria-label={`Remove ${option.label}`}
        onMouseDown={keepFieldFocus}
        onClick={onRemove}
        className="flex h-6 w-5 cursor-pointer items-center justify-center rounded text-soft hover:text-strong pointer-coarse:w-7"
      >
        ×
      </button>
    </span>
  )
}
