import { useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { SectionHead } from './SectionHead'
import type { LegendStats, RegionChoice } from './stats-data'
import { legendShare, legendsByShare, percent, pickRegion, stats, weaponShare } from './stats-data'

// flex only fills the bar when the parts add up to more than one
const percentOf = (share: number) => share * 100

type WeaponBarsProps = { region: RegionChoice; selectedKey: string | null; onSelect: (key: string) => void }

export function WeaponBars({ region, selectedKey, onSelect }: WeaponBarsProps) {
  const [hovered, setHovered] = useState<LegendStats | null>(null)
  const shown = pickRegion(region)
  const legends = legendsByShare(shown)
  const litKey = hovered?.key ?? selectedKey

  const rows = stats.weapons
    .map((weapon) => ({ weapon, share: weaponShare(weapon, shown) }))
    .sort((left, right) => right.share - left.share)

  const widest = rows[0]?.share ?? 1

  return (
    <section>
      <SectionHead title="Weapons">
        {hovered
          ? `${hovered.name}, ${hovered.weapons.join(' and ')}, ${percent(legendShare(hovered, shown))} of picks`
          : 'Share of picks with the weapon'}
      </SectionHead>
      <div className="mt-3 space-y-1.5" onMouseLeave={() => setHovered(null)}>
        {rows.map(({ weapon, share }) => (
          <div key={weapon} className="flex h-9 items-center gap-2">
            <img src={`/images/weapons/${weapon}.svg`} alt={weapon} title={weapon} className="size-9 shrink-0" />
            <div className="flex h-full min-w-0 flex-1 items-center gap-2.5">
              <div
                className="flex h-full gap-px overflow-hidden rounded-[0.25rem]"
                style={{ width: `${(share / widest) * 92}%` }}
              >
                {legends
                  .filter((legend) => legend.weapons.includes(weapon))
                  .map((legend) => (
                    <button
                      key={legend.key}
                      type="button"
                      aria-label={legend.name}
                      onClick={() => onSelect(legend.key)}
                      onMouseEnter={() => setHovered(legend)}
                      className={`h-full min-w-0 basis-0 transition-opacity duration-150 ${litKey === null || litKey === legend.key ? '' : 'opacity-35'}`}
                      style={{ flexGrow: Math.max(percentOf(legendShare(legend, shown)), 0.05) }}
                    >
                      <img
                        src={legendAvatarUrl(legend.key)}
                        alt=""
                        loading="lazy"
                        className="size-full bg-raised object-cover object-[50%_30%]"
                      />
                    </button>
                  ))}
              </div>
              <span className="numeric text-sm font-bold text-strong">{Math.round(share * 100)}%</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
