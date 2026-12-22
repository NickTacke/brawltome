import { useState } from 'react'
import { legendDisplayName } from '../home/legend-display-name'
import { formatGrouped } from '../player/player-format'
import { TileGrid } from '../player/TileGrid'
import { regionOption } from '../regions'
import { LegendColumn } from './LegendColumn'
import { LegendDetail } from './LegendDetail'
import { Choices, StatsSection } from './StatsSection'
import type { LegendStats, SeasonLegends } from './season-legends'
import {
  fromTo,
  hasLastSeason,
  legendShare,
  legendsByShare,
  percent,
  pickScope,
  playersIn,
  risesAndFalls,
  shareChange,
  weaponsOf,
} from './season-legends'
import type { RegionChoice } from './stats-regions'
import { WeaponFilter } from './WeaponFilter'

type View = 'change' | 'picks'

const viewOptions = [
  { value: 'change', label: 'Changes' },
  { value: 'picks', label: 'Pick rate' },
] as const

const tileRem = 4.25
const collapsedRows = 2
const tallestBarRem = 5

function sampleNote(season: SeasonLegends, region: RegionChoice, shown: RegionChoice): string {
  if (shown !== region) {
    return `Global, too few players from ${regionOption(region)?.label} yet`
  }

  return `${formatGrouped(playersIn(season, shown))} Diamond players`
}

type LegendTilesProps = {
  legends: LegendStats[]
  region: RegionChoice
  kind: 'pick' | 'rise' | 'fall'
  // 0 to 1, against the biggest in the chart
  sizeOf: (legend: LegendStats) => number
}

function LegendTiles({ legends, region, kind, sizeOf }: LegendTilesProps) {
  const isPick = kind === 'pick'
  const textOf = (legend: LegendStats) => (isPick ? percent(legendShare(legend, region)) : fromTo(legend, region))

  return (
    <TileGrid
      items={legends}
      keyOf={(legend) => legend.legendNameKey}
      labelOf={(legend) => `${legendDisplayName(legend.legendNameKey)}, ${textOf(legend)}`}
      // both halves share one tile size, however many legends each holds
      {...(isPick ? { minimumTileRem: tileRem, collapsedRows } : { columnsClass: 'grid-cols-4 sm:grid-cols-8' })}
      renderTile={(legend, isSelected) => (
        <LegendColumn
          legend={legend}
          text={textOf(legend)}
          barRem={sizeOf(legend) * tallestBarRem}
          kind={kind}
          isSelected={isSelected}
        />
      )}
      renderDetail={(legend, close) => <LegendDetail legend={legend} region={region} onClose={close} />}
    />
  )
}

function Half({ title, measure, ...tiles }: LegendTilesProps & { title: string; measure: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-baseline gap-2.5 text-sm">
        <h3 className="font-semibold text-text">{title}</h3>
        <span className="text-soft">{measure}</span>
      </div>
      {tiles.legends.length > 0 ? <LegendTiles {...tiles} /> : <p className="py-6 text-soft">No one yet.</p>}
    </div>
  )
}

type ViewProps = { season: SeasonLegends; region: RegionChoice }

function ChangeView({ season, region }: ViewProps) {
  const { rises, falls } = risesAndFalls(season, region)
  const biggest = Math.max(...[...rises, ...falls].map((legend) => Math.abs(shareChange(legend, region))), 0.001)
  const sizeOf = (legend: LegendStats) => Math.abs(shareChange(legend, region)) / biggest

  return (
    <div className="grid gap-x-14 gap-y-6 xl:grid-cols-2">
      <Half
        title="Played more"
        measure="by size of the rise"
        legends={rises}
        region={region}
        kind="rise"
        sizeOf={sizeOf}
      />
      <Half
        title="Played less"
        measure="by size of the drop"
        legends={falls}
        region={region}
        kind="fall"
        sizeOf={sizeOf}
      />
    </div>
  )
}

type PickViewProps = ViewProps & { weapon: string | null; onWeapon: (weapon: string | null) => void }

function PickView({ season, region, weapon, onWeapon }: PickViewProps) {
  const everyone = legendsByShare(season, region)
  // the weapon filter keeps the scale, so bars stay comparable between weapons
  const highest = Math.max(...everyone.map((legend) => legendShare(legend, region)), 0.001)

  return (
    <>
      <WeaponFilter weapons={weaponsOf(season)} weapon={weapon} onWeapon={onWeapon} />
      <div className="mt-6">
        <LegendTiles
          key={weapon}
          legends={everyone.filter((legend) => weapon === null || legend.weapons.includes(weapon))}
          region={region}
          kind="pick"
          sizeOf={(legend) => legendShare(legend, region) / highest}
        />
      </div>
    </>
  )
}

export function LegendsSection({ season, region }: ViewProps) {
  const [view, setView] = useState<View>('change')
  const [weapon, setWeapon] = useState<string | null>(null)
  const shown = pickScope(season, region)
  const isComparable = hasLastSeason(season)
  const isChange = isComparable && view === 'change'

  if (season.legends.length === 0) {
    return (
      <StatsSection id="legends" title="Legends">
        <p className="py-6 text-soft">Too few Diamond players this season yet.</p>
      </StatsSection>
    )
  }

  return (
    <StatsSection
      id="legends"
      title="Legends"
      note={`${isChange ? '1v1 pick rate vs last season' : '1v1 pick rate this season'} · ${sampleNote(season, region, shown)}`}
      controls={
        <>
          <span className="text-sm text-soft">Open a legend for its win rate</span>
          {isComparable && <Choices label="Show" value={view} options={viewOptions} onChange={setView} />}
        </>
      }
    >
      {isChange ? (
        <ChangeView key={shown} season={season} region={shown} />
      ) : (
        <PickView key={shown} season={season} region={shown} weapon={weapon} onWeapon={setWeapon} />
      )}
    </StatsSection>
  )
}
