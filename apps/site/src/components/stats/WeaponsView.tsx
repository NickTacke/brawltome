import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { widePage } from './BoardView'
import type { RegionChoice } from './RegionSelect'
import { RegionSelect } from './RegionSelect'
import { StatsHeader } from './StatsHeader'
import type { WeaponStats } from './stats-data'
import { legendByKey, percent, stats, weaponShare } from './stats-data'

const tallestBarRem = 13

function WeaponPanel({ weapon, share }: { weapon: WeaponStats; share: number }) {
  const king = stats.weaponKings.find((entry) => entry.weapon === weapon.name)

  return (
    <div className="mt-12 grid gap-x-16 gap-y-8 xl:grid-cols-[22rem_minmax(0,1fr)]">
      <div>
        <h2 className="text-4xl font-bold tracking-tight text-strong">{weapon.name}</h2>
        <p className="numeric mt-3 text-lg text-text">{percent(share)} of ranked picks</p>
        <p className="numeric mt-1 text-lg text-text">A KO every {Math.round(weapon.secondsPerKo)} seconds held</p>
        {king && (
          <p className="numeric mt-1 text-lg text-text">
            Most KOs:{' '}
            <Link
              to="/player/$id"
              params={{ id: String(king.brawlhallaId) }}
              className="font-bold text-strong hover:text-primary"
            >
              {king.name}
            </Link>
            , {king.kos.toLocaleString('en-GB')}
          </p>
        )}
      </div>
      <ul className="flex flex-wrap content-start gap-3">
        {weapon.legends.map((key) => {
          const legend = legendByKey.get(key)
          const partner = legend?.weapons.find((name) => name !== weapon.name)

          return legend ? (
            <li key={key} className="w-[6.5rem]">
              <img
                src={legendAvatarUrl(key)}
                alt=""
                className="aspect-square w-full rounded-lg bg-raised object-cover"
              />
              <span className="mt-1.5 flex items-center gap-1.5">
                <img src={`/images/weapons/${partner}.svg`} alt={partner} title={partner} className="size-5" />
                <span className="truncate text-sm font-semibold text-text">{legend.name}</span>
              </span>
            </li>
          ) : null
        })}
      </ul>
    </div>
  )
}

export function WeaponsView() {
  const [region, setRegion] = useState<RegionChoice>('all')
  const [selectedName, setSelectedName] = useState('Gauntlets')

  const weapons = useMemo(
    () => [...stats.weapons].sort((left, right) => weaponShare(right, region, null) - weaponShare(left, region, null)),
    [region],
  )

  const highest = Math.max(...weapons.map((weapon) => weaponShare(weapon, region, null)))
  const selected = weapons.find(({ name }) => name === selectedName)

  return (
    <div className={widePage}>
      <StatsHeader
        view="weapons"
        note="Ranked picks, top 1,000 of each region, end of Season 42"
        filters={<RegionSelect region={region} onRegion={setRegion} />}
      />
      <div className="mt-10 grid grid-cols-15 items-end gap-4">
        {weapons.map((weapon) => {
          const share = weaponShare(weapon, region, null)
          const isSelected = weapon.name === selectedName

          return (
            <button
              key={weapon.name}
              type="button"
              aria-label={weapon.name}
              aria-pressed={isSelected}
              onClick={() => setSelectedName(weapon.name)}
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
                src={`/images/weapons/${weapon.name}.svg`}
                alt=""
                className={`mt-2 w-full ${isSelected ? '' : 'opacity-75 group-hover:opacity-100'}`}
              />
            </button>
          )
        })}
      </div>
      {selected && <WeaponPanel weapon={selected} share={weaponShare(selected, region, null)} />}
    </div>
  )
}
