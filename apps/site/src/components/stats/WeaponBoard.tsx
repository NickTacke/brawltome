import { useMemo } from 'react'
import type { BoardFilter } from './board-tone'
import { boardTone } from './board-tone'
import { LegendTile } from './LegendTile'
import type { LegendStats } from './stats-data'
import { percent, stats, weaponShare } from './stats-data'

export type BoardFocus = { kind: 'legend' | 'weapon'; key: string } | null

const weapons = [...stats.weapons].sort(
  (left, right) => weaponShare(right, 'all', null) - weaponShare(left, 'all', null),
)
const widestBarRem = 5
const widestShare = 0.13

function pairKey(first: string, second: string): string {
  return [first, second].sort().join('+')
}

const legendByPair = new Map(stats.legends.map((legend) => [pairKey(...legend.weapons), legend]))

function isLit(focus: BoardFocus, legend: LegendStats): boolean {
  if (focus === null) {
    return true
  }

  if (focus.kind === 'weapon') {
    return legend.weapons.includes(focus.key)
  }

  const focused = stats.legends.find(({ key }) => key === focus.key)

  return focused?.weapons.some((weapon) => legend.weapons.includes(weapon)) ?? true
}

type WeaponBoardProps = {
  filter: BoardFilter
  focus: BoardFocus
  selectedKey: string
  onFocus: (focus: BoardFocus) => void
  onSelect: (key: string) => void
}

type WeaponCornerProps = { index: number } & Pick<WeaponBoardProps, 'filter' | 'focus' | 'onFocus'>

function WeaponCorner({ index, filter, focus, onFocus }: WeaponCornerProps) {
  const weapon = weapons[index]

  if (!weapon) {
    return null
  }

  const isDimmed = focus?.kind === 'weapon' && focus.key !== weapon.name
  const share = weaponShare(weapon, filter.region, filter.band)

  return (
    <button
      type="button"
      aria-label={`${weapon.name} legends`}
      onMouseEnter={() => onFocus({ kind: 'weapon', key: weapon.name })}
      onFocus={() => onFocus({ kind: 'weapon', key: weapon.name })}
      onBlur={() => onFocus(null)}
      className={`relative cursor-default transition-opacity duration-200 ${isDimmed ? 'opacity-35' : ''}`}
      style={{ gridColumn: index + 1, gridRow: index + 1 }}
    >
      <img src={`/images/weapons/${weapon.name}.svg`} alt="" className="size-full object-contain" />
      <span className="absolute top-1/2 left-full ml-2 flex -translate-y-1/2 flex-col items-start gap-1 text-left whitespace-nowrap">
        <span className="text-[0.8125rem] leading-none font-semibold text-text">
          {weapon.name} <span className="numeric font-medium text-soft">{percent(share)}</span>
        </span>
        <span
          className="h-1 rounded-sm bg-primary/55 transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: `${(share / widestShare) * widestBarRem}rem` }}
        />
      </span>
    </button>
  )
}

export function WeaponBoard({ filter, focus, selectedKey, onFocus, onSelect }: WeaponBoardProps) {
  const cells = useMemo(
    () =>
      weapons.flatMap((rowWeapon, row) =>
        weapons.slice(0, row).map((columnWeapon, column) => ({
          row,
          column,
          pair: `${rowWeapon.name} and ${columnWeapon.name}`,
          legend: legendByPair.get(pairKey(rowWeapon.name, columnWeapon.name)),
        })),
      ),
    [],
  )

  return (
    <div
      role="group"
      aria-label="Every legend by weapon pair"
      onMouseLeave={() => onFocus(null)}
      className="grid gap-1"
      style={{ gridTemplateColumns: 'repeat(15, 3.25rem)', gridAutoRows: '3.25rem' }}
    >
      {cells.map(({ row, column, pair, legend }) =>
        legend ? (
          <button
            key={pair}
            type="button"
            aria-label={`${legend.name}, ${pair}`}
            aria-pressed={legend.key === selectedKey}
            onMouseEnter={() => onFocus({ kind: 'legend', key: legend.key })}
            onFocus={() => onFocus({ kind: 'legend', key: legend.key })}
            onClick={() => onSelect(legend.key)}
            className="min-w-0"
            style={{ gridColumn: column + 1, gridRow: row + 1 }}
          >
            <LegendTile
              legend={legend}
              tone={boardTone(legend, filter)}
              isDimmed={!isLit(focus, legend)}
              isSelected={legend.key === selectedKey}
            />
          </button>
        ) : (
          <span
            key={pair}
            title={`No legend has ${pair} yet`}
            className="rounded-md bg-white/[0.018]"
            style={{ gridColumn: column + 1, gridRow: row + 1 }}
          />
        ),
      )}
      {weapons.map((weapon, index) => (
        <WeaponCorner key={weapon.name} index={index} filter={filter} focus={focus} onFocus={onFocus} />
      ))}
    </div>
  )
}
