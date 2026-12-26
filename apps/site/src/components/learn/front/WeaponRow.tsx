import type { Codex } from '../codex/codex'

type WeaponRowProps = { codex: Codex; weapon: string; onPick: (weapon: string) => void }

// the icons of /stats. one without a string yet is dim, and says so once it is picked
export function WeaponRow({ codex, weapon, onPick }: WeaponRowProps) {
  const withEntries = new Set(codex.entries.map((entry) => entry.weapon))

  return (
    <fieldset aria-label="Weapon" className="flex flex-wrap items-center gap-2">
      {codex.weapons.map(({ weapon: name }) => {
        const isPicked = name === weapon

        return (
          <button
            key={name}
            type="button"
            aria-pressed={isPicked}
            aria-label={name}
            onClick={() => onPick(name)}
            className={`rounded-md p-1 ${isPicked ? 'ring-2 ring-primary' : ''} ${withEntries.has(name) || isPicked ? '' : 'opacity-40'}`}
          >
            <img src={`/images/weapons/${name}.svg`} alt="" className="size-7" />
          </button>
        )
      })}
    </fieldset>
  )
}
