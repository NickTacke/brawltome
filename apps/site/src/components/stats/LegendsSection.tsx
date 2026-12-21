import { useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { formatGrouped } from '../player/player-format'
import { TileGrid } from '../player/TileGrid'
import { regionOption } from '../regions'
import { LegendDetail } from './LegendDetail'
import type { LegendMetric } from './legend-metrics'
import { legendMetrics, metricOptions } from './legend-metrics'
import { Choices, Headline, StatsSection } from './StatsSection'
import type { LegendStats, RegionChoice } from './stats-data'
import { legendShare, percent, pickRegion, points, shareChange, stats } from './stats-data'
import { WeaponFilter } from './WeaponFilter'

const tileRem = 4
const collapsedRows = 2
const tallestBarRem = 5

type LegendColumnProps = {
  legend: LegendStats
  text: string
  barRem: number
  barColour: string
  isSelected: boolean
}

function LegendColumn({ legend, text, barRem, barColour, isSelected }: LegendColumnProps) {
  return (
    <span className="flex h-full flex-col items-center">
      {/* the margin, not justify-end, so a row that is still clipped spills down and not over the row above */}
      <span className="numeric mt-auto text-xs font-bold text-soft group-hover:text-strong">{text}</span>
      <span
        className={`mt-0.5 block w-3/5 rounded-t-[0.1875rem] transition-[height,filter] duration-200 ease-out group-hover:brightness-125 ${barColour}`}
        style={{ height: `${barRem}rem` }}
      />
      <img
        src={legendAvatarUrl(legend.key)}
        alt=""
        loading="lazy"
        className={`block aspect-square w-full rounded-md bg-raised object-cover object-top transition-[filter] group-hover:brightness-115 ${isSelected ? 'ring-2 ring-primary' : ''}`}
      />
      <span className="mt-1 block w-full truncate text-center text-xs font-semibold text-text">{legend.name}</span>
    </span>
  )
}

function barColour(metric: LegendMetric, amount: number): string {
  if (metric !== 'change') {
    return 'bg-primary/65'
  }

  return amount > 0 ? 'bg-emerald-500/80' : 'bg-red-500/75'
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
          {points(shareChange(legend, region))} since S{stats.season - 1}
        </div>
      </div>
    </div>
  )
}

function SampleNote({ region }: { region: RegionChoice }) {
  const shown = pickRegion(region)
  const players = shown === 'all' ? stats.players : stats.regionPlayers[shown]

  return (
    <p className="numeric mt-4 text-[0.8125rem] text-soft">
      {shown === region ? '' : `Not enough players from ${regionOption(region)?.label} yet, so this is global. `}
      From {formatGrouped(players)} Platinum and Diamond players.
    </p>
  )
}

export function LegendsSection({ region }: { region: RegionChoice }) {
  const [metricKey, setMetricKey] = useState<LegendMetric>('picks')
  const [weapon, setWeapon] = useState<string | null>(null)
  const shown = pickRegion(region)
  const metric = legendMetrics[metricKey]
  const legends = metric.legends(shown).filter((legend) => weapon === null || legend.weapons.includes(weapon))
  const highest = Math.max(...metric.legends(shown).map((legend) => Math.abs(metric.amount(legend, shown))), 0.001)
  const [first] = legends

  const side = (
    <>
      <Choices label="Show" value={metricKey} options={metricOptions} onChange={setMetricKey} />
      {first && (
        <div className="mt-5 flex items-center gap-3">
          <img src={legendAvatarUrl(first.key)} alt="" className="size-16 rounded-lg bg-raised object-cover" />
          <div className="-mt-3">
            <Headline note={metric.headline(first.name)}>{metric.text(metric.amount(first, shown))}</Headline>
          </div>
        </div>
      )}
      <SampleNote region={region} />
    </>
  )

  return (
    <StatsSection id="legends" title="Legends" side={side}>
      <WeaponFilter region={shown} weapon={weapon} onWeapon={setWeapon} />
      <div className="mt-5">
        <TileGrid
          key={`${metricKey}-${weapon}`}
          items={legends}
          keyOf={(legend) => legend.key}
          labelOf={(legend) => legend.name}
          minimumTileRem={tileRem}
          collapsedRows={collapsedRows}
          renderTile={(legend, isSelected) => {
            const amount = metric.amount(legend, shown)

            return (
              <LegendColumn
                legend={legend}
                text={metric.text(amount)}
                barRem={(Math.abs(amount) / highest) * tallestBarRem}
                barColour={barColour(metricKey, amount)}
                isSelected={isSelected}
              />
            )
          }}
          renderCard={(legend) => <LegendCard legend={legend} region={shown} />}
          renderDetail={(legend, close) => <LegendDetail legend={legend} region={shown} onClose={close} />}
        />
      </div>
    </StatsSection>
  )
}
