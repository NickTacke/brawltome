import { useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { formatGrouped } from '../player/player-format'
import { TileGrid } from '../player/TileGrid'
import { regionOption } from '../regions'
import { LegendColumn } from './LegendColumn'
import { LegendDetail } from './LegendDetail'
import { movedLegends, risesAndFalls } from './legend-metrics'
import { Choices, StatsSection } from './StatsSection'
import type { LegendStats, RegionChoice } from './stats-data'
import {
  fromTo,
  isChangeClear,
  legendShare,
  legendsByShare,
  percent,
  pickRegion,
  shareChange,
  stats,
} from './stats-data'
import { WeaponFilter } from './WeaponFilter'

type View = 'change' | 'picks'

const viewOptions = [
  { value: 'change', label: 'Changes' },
  { value: 'picks', label: 'Pick rate' },
] as const

const tileRem = 4.25
const collapsedRows = 2
const tallestBarRem = 5

function sampleNote(region: RegionChoice, shown: RegionChoice): string {
  if (shown !== region) {
    return `Worldwide, too few players from ${regionOption(region)?.label} yet`
  }

  const players = shown === 'all' ? stats.players : stats.regionPlayers[shown]

  return `${formatGrouped(players)} Plat and Diamond players`
}

function LegendCard({ legend, region }: { legend: LegendStats; region: RegionChoice }) {
  const last = percent(legend.lastSeason[region].last)

  return (
    <div className="flex items-center gap-3">
      <img src={legendAvatarUrl(legend.key)} alt="" className="size-12 rounded-md bg-raised object-cover" />
      <div>
        <div className="font-bold text-strong">{legend.name}</div>
        <div className="text-xs text-soft">{legend.weapons.join(' and ')}</div>
        <div className="numeric mt-0.5 text-xs text-soft">
          <span className="font-bold text-strong">{percent(legendShare(legend, region))}</span> of games,{' '}
          {isChangeClear(legend, region) ? `was ${last}` : 'same as last season'}
        </div>
      </div>
    </div>
  )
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
      keyOf={(legend) => legend.key}
      labelOf={(legend) => `${legend.name}, ${textOf(legend)}`}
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
      isCardHintShown={false}
      renderCard={(legend) => <LegendCard legend={legend} region={region} />}
      renderDetail={(legend, close) => <LegendDetail legend={legend} region={region} onClose={close} />}
    />
  )
}

function Half({ title, order, ...tiles }: LegendTilesProps & { title: string; order: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-baseline gap-2.5 text-sm">
        <h3 className="font-semibold text-text">{title}</h3>
        <span className="text-soft">{order}</span>
      </div>
      {tiles.legends.length > 0 ? <LegendTiles {...tiles} /> : <p className="py-6 text-soft">No one yet.</p>}
    </div>
  )
}

function ChangeView({ region }: { region: RegionChoice }) {
  const moved = movedLegends(region)
  const { rises, falls } = risesAndFalls(moved, region)
  const biggest = Math.max(...moved.map((legend) => Math.abs(shareChange(legend, region))), 0.001)
  const sizeOf = (legend: LegendStats) => Math.abs(shareChange(legend, region)) / biggest

  return (
    <div className="grid gap-x-14 gap-y-6 xl:grid-cols-2">
      <Half
        title="Played more"
        order="biggest rise first"
        legends={rises}
        region={region}
        kind="rise"
        sizeOf={sizeOf}
      />
      <Half
        title="Played less"
        order="biggest drop first"
        legends={falls}
        region={region}
        kind="fall"
        sizeOf={sizeOf}
      />
    </div>
  )
}

function PickView({ region }: { region: RegionChoice }) {
  const [weapon, setWeapon] = useState<string | null>(null)
  const everyone = legendsByShare(region)
  // the weapon filter keeps the scale, so bars stay comparable between weapons
  const highest = Math.max(...everyone.map((legend) => legendShare(legend, region)), 0.001)

  return (
    <>
      <WeaponFilter weapon={weapon} onWeapon={setWeapon} />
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

export function LegendsSection({ region }: { region: RegionChoice }) {
  const [view, setView] = useState<View>('change')
  const shown = pickRegion(region)
  const isChange = view === 'change'
  const ViewShown = isChange ? ChangeView : PickView

  return (
    <StatsSection
      id="legends"
      title="Legends"
      note={`${isChange ? '1v1 pick rate vs last season' : '1v1 pick rate this season'} · ${sampleNote(region, shown)}`}
      controls={<Choices label="Show" value={view} options={viewOptions} onChange={setView} />}
    >
      <ViewShown key={shown} region={shown} />
    </StatsSection>
  )
}
