import type { ComboSummary } from '@brawltome/game-player'
import { WeaponIcon } from '../match/WeaponIcon'
import { columnLabel } from '../player/player-styles'
import { ComboRow, rowColumns, rowHeightRem } from './ComboRow'
import type { LearnChoice } from './learn-choice'
import { combosOf, firstOf, weaponsOf } from './learn-choice'
import { mostDamage } from './true-range'

type ComboListProps = { combos: ComboSummary[]; choice: LearnChoice; onPick: (choice: LearnChoice) => void }

function WeaponTabs({ combos, choice, onPick }: ComboListProps) {
  const pickWeapon = (weapon: string) => {
    // the tab that is open stays on its combo
    if (weapon !== choice.weapon || !choice.combo) {
      onPick(firstOf(combos, weapon))
    }
  }

  return (
    <fieldset aria-label="Weapon" className="flex flex-wrap gap-1.5">
      {weaponsOf(combos).map((weapon) => (
        <button
          key={weapon}
          type="button"
          aria-pressed={weapon === choice.weapon}
          onClick={() => pickWeapon(weapon)}
          className={`flex h-10 cursor-pointer items-center gap-2 rounded-control pr-3.5 pl-2 text-base font-semibold transition-colors ${weapon === choice.weapon ? 'bg-raised text-strong' : 'text-soft hover:text-text'}`}
        >
          <WeaponIcon
            weapon={weapon}
            className={`size-7 ${weapon === choice.weapon ? '' : 'opacity-60'}`}
            isDecorative
          />
          {weapon}
          <span className="numeric text-sm font-normal text-soft">{combosOf(combos, weapon).length}</span>
        </button>
      ))}
    </fieldset>
  )
}

// a row of its own, as it has no combo to show
function RoomRow({ choice, onPick }: Pick<ComboListProps, 'choice' | 'onPick'>) {
  const isOpen = choice.combo === null

  return (
    <div className="mt-3 border-t border-line/60 pt-3 pointer-coarse:hidden">
      <button
        type="button"
        aria-current={isOpen}
        onClick={() => onPick({ weapon: choice.weapon, combo: null })}
        className={`flex h-10.5 w-full cursor-pointer items-center justify-between gap-4 rounded-control px-3 text-left transition-colors ${isOpen ? 'bg-raised' : 'hover:bg-white/[0.05]'}`}
      >
        <span className="text-body font-semibold text-strong">Training room</span>
        <span className="text-sm text-soft">no combo, your pick of opponent</span>
      </button>
    </div>
  )
}

// over the bars, what their two ends stand for
function BarScale() {
  return (
    <div className={`mt-4 mb-2.5 ${rowColumns}`}>
      <span className={`numeric col-start-2 flex justify-between ${columnLabel}`}>
        {/* a phone's bars are too short for all of it */}
        <span className="relative">
          <span className="max-sm:absolute max-sm:right-full max-sm:mr-1">True at </span>0%
        </span>
        <span>{mostDamage}%</span>
      </span>
    </div>
  )
}

export function ComboList({ combos, choice, onPick }: ComboListProps) {
  const mostRows = Math.max(0, ...weaponsOf(combos).map((weapon) => combosOf(combos, weapon).length))

  return (
    <>
      <WeaponTabs combos={combos} choice={choice} onPick={onPick} />
      <BarScale />
      {/* as high for every weapon, so what is under it stays where it is */}
      <ul style={{ minHeight: `${mostRows * rowHeightRem}rem` }}>
        {combosOf(combos, choice.weapon).map((combo) => (
          <li key={combo.id}>
            <ComboRow
              combo={combo}
              isShown={combo.id === choice.combo?.id}
              onPick={() => onPick({ weapon: combo.weapon, combo })}
            />
          </li>
        ))}
      </ul>
      <RoomRow choice={choice} onPick={onPick} />
    </>
  )
}
