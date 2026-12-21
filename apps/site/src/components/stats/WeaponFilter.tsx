import type { RegionChoice } from './stats-data'
import { stats, weaponShare } from './stats-data'

type WeaponFilterProps = { region: RegionChoice; weapon: string | null; onWeapon: (weapon: string | null) => void }

export function WeaponFilter({ region, weapon, onWeapon }: WeaponFilterProps) {
  const rows = stats.weapons
    .map((name) => ({ name, share: weaponShare(name, region) }))
    .sort((left, right) => right.share - left.share)

  return (
    <fieldset
      aria-label="Weapon"
      className="grid grid-cols-8 gap-x-1.5 gap-y-3 border-b border-line/60 pb-4 md:grid-cols-15"
    >
      {rows.map(({ name, share }) => {
        const isShown = weapon === null || weapon === name

        return (
          <button
            key={name}
            type="button"
            aria-pressed={weapon === name}
            aria-label={name}
            title={name}
            onClick={() => onWeapon(weapon === name ? null : name)}
            className={`group flex flex-col items-center transition-opacity ${isShown ? '' : 'opacity-40 hover:opacity-100'}`}
          >
            <img
              src={`/images/weapons/${name}.svg`}
              alt=""
              className={`size-9 max-sm:size-8 ${weapon === name ? 'rounded-md ring-2 ring-primary' : ''}`}
            />
            <span className="numeric mt-1 text-xs font-semibold text-soft group-hover:text-strong">
              {Math.round(share * 100)}%
            </span>
          </button>
        )
      })}
    </fieldset>
  )
}
