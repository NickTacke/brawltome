import { useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { formatGrouped } from '../player/player-format'
import { TileGrid } from '../player/TileGrid'
import { regionOption } from '../regions'
import type { LegendColumnProps } from './LegendColumns'
import { FallColumn, PickColumn, RiseColumn } from './LegendColumns'
import { LegendDetail } from './LegendDetail'
import type { LegendMetric } from './legend-metrics'
import { legendMetrics, metricOptions, risesAndFalls } from './legend-metrics'
import { Choices, StatsSection } from './StatsSection'
import type { LegendStats, RegionChoice } from './stats-data'
import { isChangeClear, legendShare, percent, pickRegion, points, shareChange, stats } from './stats-data'
import { WeaponFilter } from './WeaponFilter'

const tileRem = 4.25
const collapsedRows = 2

function changeText(legend: LegendStats, region: RegionChoice): string {
  const lastSeason = `S${stats.season - 1}`

  return isChangeClear(legend, region)
    ? `${points(shareChange(legend, region))} since ${lastSeason}`
    : `about the same as ${lastSeason}`
}

function LegendCard({ legend, region }: { legend: LegendStats; region: RegionChoice }) {
  return (
    <div className="flex items-center gap-3">
      <img src={legendAvatarUrl(legend.key)} alt="" className="size-12 rounded-md bg-raised object-cover" />
      <div>
        <div className="font-bold text-strong">{legend.name}</div>
        <div className="text-xs text-soft">{legend.weapons.join(' and ')}</div>
        <div className="numeric mt-0.5 text-xs text-soft">
          <span className="font-bold text-strong">{percent(legendShare(legend, region))}</span> picks,{' '}
          {changeText(legend, region)}
        </div>
      </div>
    </div>
  )
}

function sampleNote(region: RegionChoice, shown: RegionChoice): string {
  const players = shown === 'all' ? stats.players : stats.regionPlayers[shown]
  const sample = `${formatGrouped(players)} Platinum and Diamond players`

  return shown === region ? sample : `${sample} worldwide, too few from ${regionOption(region)?.label} yet`
}

type LegendChartProps = { metricKey: LegendMetric; weapon: string | null; region: RegionChoice }

function LegendChart({ metricKey, weapon, region }: LegendChartProps) {
  const metric = legendMetrics[metricKey]
  const isChange = metricKey === 'change'
  const everyone = metric.legends(region)
  const withWeapon = everyone.filter((legend) => weapon === null || legend.weapons.includes(weapon))
  const legends = isChange ? risesAndFalls(withWeapon, region) : withWeapon
  // the weapon filter keeps the scale, so bars stay comparable between weapons
  const biggest = Math.max(...everyone.map((legend) => Math.abs(metric.amount(legend, region))), 0.001)

  if (legends.length === 0) {
    return <p className="py-10 text-soft">No {weapon} legend clearly up or down yet.</p>
  }

  function renderTile(legend: LegendStats, isSelected: boolean) {
    const amount = metric.amount(legend, region)

    const column: LegendColumnProps = {
      legend,
      isSelected,
      text: metric.text(amount),
      size: Math.abs(amount) / biggest,
    }

    if (!isChange) {
      return <PickColumn {...column} />
    }

    return amount > 0 ? <RiseColumn {...column} /> : <FallColumn {...column} />
  }

  return (
    <TileGrid
      items={legends}
      keyOf={(legend) => legend.key}
      labelOf={(legend) => `${legend.name}, ${metric.text(metric.amount(legend, region))}`}
      minimumTileRem={tileRem}
      {...(isChange ? {} : { collapsedRows })}
      renderTile={renderTile}
      renderCard={(legend) => <LegendCard legend={legend} region={region} />}
      renderDetail={(legend, close) => <LegendDetail legend={legend} region={region} onClose={close} />}
    />
  )
}

export function LegendsSection({ region }: { region: RegionChoice }) {
  const [metricKey, setMetricKey] = useState<LegendMetric>('change')
  const [weapon, setWeapon] = useState<string | null>(null)
  const shown = pickRegion(region)

  return (
    <StatsSection
      id="legends"
      title="Legends"
      note={`${legendMetrics[metricKey].note} among ${sampleNote(region, shown)}`}
      controls={<Choices label="Show" value={metricKey} options={metricOptions} onChange={setMetricKey} />}
    >
      <WeaponFilter weapon={weapon} onWeapon={setWeapon} />
      <div className="mt-4">
        <LegendChart key={`${metricKey}-${weapon}-${shown}`} metricKey={metricKey} weapon={weapon} region={shown} />
      </div>
    </StatsSection>
  )
}
