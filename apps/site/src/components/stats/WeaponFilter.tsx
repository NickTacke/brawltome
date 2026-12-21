import { stats } from './stats-data'

type WeaponFilterProps = { weapon: string | null; onWeapon: (weapon: string | null) => void }

export function WeaponFilter({ weapon, onWeapon }: WeaponFilterProps) {
  return (
    <fieldset aria-label="Weapon" className="flex flex-wrap items-center gap-x-2 gap-y-2">
      <span className="mr-2 text-sm text-soft max-sm:w-full">Weapon:</span>
      {stats.weapons.map((name) => {
        const isSelected = weapon === name
        const isShown = weapon === null || isSelected

        return (
          <button
            key={name}
            type="button"
            aria-pressed={isSelected}
            aria-label={name}
            title={name}
            onClick={() => onWeapon(isSelected ? null : name)}
            className={`rounded-md transition-opacity ${isShown ? 'hover:brightness-125' : 'opacity-40 hover:opacity-100'} ${isSelected ? 'ring-2 ring-primary' : ''}`}
          >
            <img src={`/images/weapons/${name}.svg`} alt="" className="size-8" />
          </button>
        )
      })}
      {weapon !== null && (
        <>
          <span className="ml-2 text-sm font-semibold text-strong">{weapon}</span>
          <button
            type="button"
            onClick={() => onWeapon(null)}
            className="ml-2 h-8 text-sm font-semibold text-soft transition-colors hover:text-strong"
          >
            All weapons
          </button>
        </>
      )}
    </fieldset>
  )
}
