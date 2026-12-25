import { useState } from 'react'

type WeaponFilterProps = { weapons: string[]; weapon: string | null; onWeapon: (weapon: string | null) => void }

export function WeaponFilter({ weapons, weapon, onWeapon }: WeaponFilterProps) {
  const [pointed, setPointed] = useState<string | null>(null)
  const named = weapon ?? pointed

  return (
    <fieldset aria-label="Weapon" className="flex flex-wrap items-center gap-x-2 gap-y-2">
      <span className="mr-2 text-sm text-soft max-sm:w-full">Weapon:</span>
      {weapons.map((name) => {
        const isSelected = weapon === name
        const isShown = weapon === null || isSelected

        return (
          <button
            key={name}
            type="button"
            aria-pressed={isSelected}
            aria-label={name}
            title={name}
            onMouseEnter={() => setPointed(name)}
            onMouseLeave={() => setPointed(null)}
            onFocus={() => setPointed(name)}
            onBlur={() => setPointed(null)}
            onClick={() => onWeapon(isSelected ? null : name)}
            className={`rounded-md p-1 transition-[background-color,opacity] hover:bg-white/[0.09] ${isShown ? '' : 'opacity-40 hover:opacity-100'} ${isSelected ? 'ring-2 ring-primary' : ''}`}
          >
            <img src={`/images/weapons/${name}.svg`} alt="" className="size-7" />
          </button>
        )
      })}
      {named !== null && <span className="ml-2 text-sm font-semibold text-strong">{named}</span>}
      {weapon !== null && (
        <button
          type="button"
          onClick={() => onWeapon(null)}
          className="ml-2 h-8 text-sm font-semibold text-soft transition-colors hover:text-strong"
        >
          All weapons
        </button>
      )}
    </fieldset>
  )
}
