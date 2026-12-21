import { useMemo, useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { widePage } from './page-width'
import { RegionSelect } from './RegionSelect'
import { StatsHeader } from './StatsHeader'
import type { RegionChoice } from './stats-data'
import { coveredRegions, legendShare, legendsByShare, percent, picksNote, stats, weaponShare } from './stats-data'

const tallestBarRem = 13

function WeaponPanel({ weapon, region }: { weapon: string; region: RegionChoice }) {
  const legends = legendsByShare(region).filter((legend) => legend.weapons.includes(weapon))

  return (
    <div className="mt-12 grid gap-x-16 gap-y-8 xl:grid-cols-[22rem_minmax(0,1fr)]">
      <div>
        <h2 className="text-4xl font-bold tracking-tight text-strong">{weapon}</h2>
        <p className="numeric mt-3 text-lg text-text">On {percent(weaponShare(weapon, region))} of picked legends</p>
      </div>
      <ul className="flex flex-wrap content-start gap-3">
        {legends.map((legend) => (
          <li key={legend.key} className="w-[7rem]">
            <img
              src={legendAvatarUrl(legend.key)}
              alt=""
              className="aspect-square w-full rounded-lg bg-raised object-cover"
            />
            <span className="mt-1.5 flex items-baseline justify-between gap-1.5 text-sm">
              <span className="truncate font-semibold text-text">{legend.name}</span>
              <span className="numeric text-soft">{percent(legendShare(legend, region))}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function WeaponsView() {
  const [region, setRegion] = useState<RegionChoice>('all')
  const [selectedName, setSelectedName] = useState('Spear')

  const weapons = useMemo(
    () => [...stats.weapons].sort((left, right) => weaponShare(right, region) - weaponShare(left, region)),
    [region],
  )

  const highest = Math.max(...weapons.map((weapon) => weaponShare(weapon, region)))

  return (
    <div className={widePage}>
      <StatsHeader
        view="weapons"
        note={picksNote(region)}
        filters={<RegionSelect region={region} regions={coveredRegions} onRegion={setRegion} />}
      />
      <div className="mt-10 grid grid-cols-15 items-end gap-4">
        {weapons.map((weapon) => {
          const share = weaponShare(weapon, region)
          const isSelected = weapon === selectedName

          return (
            <button
              key={weapon}
              type="button"
              aria-label={weapon}
              aria-pressed={isSelected}
              onClick={() => setSelectedName(weapon)}
              className="group flex flex-col items-center"
            >
              <span className={`numeric font-bold ${isSelected ? 'text-strong' : 'text-soft group-hover:text-text'}`}>
                {percent(share)}
              </span>
              <span
                className={`mt-2 w-3/5 rounded-t-[0.1875rem] transition-[height,background-color] duration-300 ease-out ${isSelected ? 'bg-primary' : 'bg-primary/40 group-hover:bg-primary/60'}`}
                style={{ height: `${(share / highest) * tallestBarRem}rem` }}
              />
              <img
                src={`/images/weapons/${weapon}.svg`}
                alt=""
                className={`mt-2 w-full ${isSelected ? '' : 'opacity-75 group-hover:opacity-100'}`}
              />
            </button>
          )
        })}
      </div>
      <WeaponPanel weapon={selectedName} region={region} />
    </div>
  )
}
