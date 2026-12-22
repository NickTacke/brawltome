import { useState } from 'react'
import { legendDisplayName } from '../home/legend-display-name'
import { TileGrid } from '../player/TileGrid'
import { regionOption } from '../regions'
import { LegendColumn } from './LegendColumn'
import { LegendDetail } from './LegendDetail'
import { Choices, StatsSection } from './StatsSection'
import type { LegendStats, SeasonLegends } from './season-legends'
import {
  changeIn,
  changeSampleText,
  fromTo,
  hasLastSeason,
  legendShare,
  legendsByShare,
  percent,
  pickSampleText,
  risesAndFalls,
  scopeFor,
  shareChange,
  weaponsOf,
} from './season-legends'
import type { RegionChoice } from './stats-regions'
import { WeaponFilter } from './WeaponFilter'

type View = 'change' | 'picks'

const viewOptions = [
  { value: 'picks', label: 'Pick rate' },
  { value: 'change', label: 'Changes' },
] as const

const tileRem = 4.25
const collapsedRows = 2
const tallestBarRem = 5

type LegendTilesProps = {
  season: SeasonLegends
  legends: LegendStats[]
  region: RegionChoice
  kind: 'pick' | 'rise' | 'fall'
  textOf: (legend: LegendStats) => string
  // 0 to 1, against the biggest in the chart
  sizeOf: (legend: LegendStats) => number
}

function LegendTiles({ season, legends, region, kind, textOf, sizeOf }: LegendTilesProps) {
  return (
    <TileGrid
      items={legends}
      keyOf={(legend) => legend.legendNameKey}
      labelOf={(legend) => `${legendDisplayName(legend.legendNameKey)}, ${textOf(legend)}`}
      // both halves share one tile size, however many legends each holds
      {...(kind === 'pick'
        ? { minimumTileRem: tileRem, collapsedRows }
        : { columnsClass: 'grid-cols-4 sm:grid-cols-8' })}
      renderTile={(legend, isSelected) => (
        <LegendColumn
          legend={legend}
          text={textOf(legend)}
          barRem={sizeOf(legend) * tallestBarRem}
          kind={kind}
          isSelected={isSelected}
        />
      )}
      renderDetail={(legend, close) => <LegendDetail season={season} legend={legend} region={region} onClose={close} />}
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
  const scope = scopeFor(season.changeScopes, region)
  const { rises, falls } = risesAndFalls(season, scope)
  const biggest = Math.max(...[...rises, ...falls].map((legend) => Math.abs(shareChange(legend, scope))), 0.001)

  const tiles = {
    season,
    region,
    sizeOf: (legend: LegendStats) => Math.abs(shareChange(legend, scope)) / biggest,
    textOf: (legend: LegendStats) => {
      const change = changeIn(legend, scope)

      return change ? fromTo(change) : ''
    },
  }

  return (
    <div className="grid gap-x-14 gap-y-6 xl:grid-cols-2">
      <Half title="Played more" measure="by size of the rise" legends={rises} kind="rise" {...tiles} />
      <Half title="Played less" measure="by size of the drop" legends={falls} kind="fall" {...tiles} />
    </div>
  )
}

type PickViewProps = ViewProps & { weapon: string | null; onWeapon: (weapon: string | null) => void }

function PickView({ season, region, weapon, onWeapon }: PickViewProps) {
  const scope = scopeFor(season.scopes, region)
  const everyone = legendsByShare(season, scope)
  // the weapon filter keeps the scale, so bars stay comparable between weapons
  const highest = Math.max(...everyone.map((legend) => legendShare(legend, scope)), 0.001)

  return (
    <>
      <WeaponFilter weapons={weaponsOf(season)} weapon={weapon} onWeapon={onWeapon} />
      <div className="mt-6">
        <LegendTiles
          key={weapon}
          season={season}
          legends={everyone.filter((legend) => weapon === null || legend.weapons.includes(weapon))}
          region={region}
          kind="pick"
          textOf={(legend) => percent(legendShare(legend, scope))}
          sizeOf={(legend) => legendShare(legend, scope) / highest}
        />
      </div>
    </>
  )
}

function noteOf(season: SeasonLegends, region: RegionChoice, isChange: boolean): string {
  const topic = isChange ? '1v1 pick rate vs last season' : '1v1'
  const scope = scopeFor(isChange ? season.changeScopes : season.scopes, region)

  if (scope !== region) {
    const seen = isChange ? 'seen in both' : 'yet'

    return `${topic} · Global, too few players from ${regionOption(region)?.label} ${seen}`
  }

  return `${topic} · ${isChange ? changeSampleText(season, scope) : pickSampleText(season, scope)}`
}

export function LegendsSection({ season, region }: ViewProps) {
  const [view, setView] = useState<View>('picks')
  const [weapon, setWeapon] = useState<string | null>(null)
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
      note={noteOf(season, region, isChange)}
      controls={
        <>
          <span className="text-sm text-soft">Open a legend for its win rate</span>
          {isComparable && <Choices label="Show" value={view} options={viewOptions} onChange={setView} />}
        </>
      }
    >
      {isChange ? (
        <ChangeView key={scopeFor(season.changeScopes, region)} season={season} region={region} />
      ) : (
        <PickView
          key={scopeFor(season.scopes, region)}
          season={season}
          region={region}
          weapon={weapon}
          onWeapon={setWeapon}
        />
      )}
    </StatsSection>
  )
}
