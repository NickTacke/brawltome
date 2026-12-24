import { useState } from 'react'
import { FilterSelect } from '../FilterSelect'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { LegendExpanded } from './LegendExpanded'
import type { LegendPlace } from './LegendPlace'
import { LegendPlaces, PlaceBadge, placeOnTile } from './LegendPlace'
import {
  formatCompact,
  formatGrouped,
  formatHours,
  legendName,
  rankBanner,
  tierColour,
  tierName,
  winPercent,
  winRateColour,
} from './player-format'
import { sectionTitle } from './player-styles'
import type { LegendSortKey } from './roster-sort'
import { defaultLegendSort, legendSortOptions, legendSorts, sortLegends } from './roster-sort'
import { CardStat } from './StatCells'
import { TileGrid } from './TileGrid'
import type { CareerLegend, RankedLegend } from './weapon-stats'

const legendTileRem = 4.25
const legendCollapsedRows = 3
const frameStrengthPercent = 50
const maximumLevel = 100

type SeenLegend = { legend: CareerLegend; ranked: RankedLegend | undefined; place: LegendPlace | undefined }

function LegendCard({ legend, ranked, place }: SeenLegend) {
  const percent = winPercent(legend.wins, legend.games)

  return (
    <>
      <div className="flex items-center gap-2.5">
        <img
          src={legendAvatarUrl(legend.legendNameKey)}
          alt=""
          className="size-10 shrink-0 rounded-md bg-raised object-cover object-top"
        />
        <div className="min-w-0">
          <div className="truncate font-bold text-strong capitalize">{legendName(legend.legendNameKey)}</div>
          <div className="numeric text-xs text-soft">
            Lvl {legend.level} · {formatCompact(legend.xp)} XP
          </div>
        </div>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        <CardStat label="Games">{formatCompact(legend.games)}</CardStat>
        <CardStat label="Win rate">
          <span className={winRateColour(percent)}>{percent.toFixed(1)}%</span>
        </CardStat>
        <CardStat label="Time">{formatHours(legend.matchTime)}</CardStat>
      </div>
      {ranked && (
        <div className="mt-2.5 flex items-center gap-2.5 border-t border-line/50 pt-2.5">
          <img src={rankBanner(ranked.tier)} alt="" className="h-9 w-6 shrink-0 object-contain" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2.5">
              <div className="min-w-0 truncate text-sm font-semibold text-text">{tierName(ranked.tier)}</div>
              <div className="numeric text-sm font-bold text-strong">{formatGrouped(ranked.rating)}</div>
            </div>
            {place && <LegendPlaces place={place} />}
          </div>
        </div>
      )}
    </>
  )
}

type LegendTileProps = SeenLegend & { value: string; isSelected: boolean }

function LegendTile({ legend, ranked, place, value, isSelected }: LegendTileProps) {
  const shownPlace = placeOnTile(place)
  const frameColour = `color-mix(in srgb, ${tierColour(ranked?.tier)} ${frameStrengthPercent}%, var(--color-ink))`

  return (
    <span
      className={`relative block overflow-hidden rounded-lg p-[0.125rem] pb-0 transition-transform duration-150 group-hover:scale-105 motion-reduce:group-hover:scale-100 ${isSelected ? 'ring-2 ring-primary' : ''}`}
      style={{ backgroundColor: frameColour }}
    >
      <img
        src={legendAvatarUrl(legend.legendNameKey)}
        alt=""
        loading="lazy"
        className="block aspect-square w-full rounded-md bg-raised object-cover object-top"
      />
      {shownPlace && <PlaceBadge>{shownPlace}</PlaceBadge>}
      <span className="block truncate py-0.5 text-center text-[0.8125rem] leading-tight font-bold tracking-tight text-strong tabular-nums">
        {value}
      </span>
    </span>
  )
}

// a tile's label stands in for all that is in it
function tileLabel({ legendNameKey }: CareerLegend, place: LegendPlace | undefined): string {
  const name = legendName(legendNameKey)
  const shownPlace = placeOnTile(place)

  return shownPlace ? `${name}, ${shownPlace} Global` : name
}

type LegendRosterProps = {
  playerId: number
  legends: CareerLegend[]
  rankedLegends: RankedLegend[]
  places: LegendPlace[]
}

export function LegendRoster({ playerId, legends, rankedLegends, places }: LegendRosterProps) {
  const [sort, setSort] = useState<LegendSortKey>(defaultLegendSort)

  if (legends.length === 0) {
    return null
  }

  const rankedById = new Map(rankedLegends.map((ranked) => [ranked.legendId, ranked]))
  const placeById = new Map(places.map((place) => [place.legend.id, place]))
  const rankedOf = (legend: CareerLegend) => rankedById.get(legend.legendId)
  const placeOf = (legend: CareerLegend) => placeById.get(legend.legendId)
  const seenOf = (legend: CareerLegend) => ({ legend, ranked: rankedOf(legend), place: placeOf(legend) })
  const tileValue = (legend: CareerLegend) => legendSorts[sort].value(legend, rankedOf(legend))
  const sorted = sortLegends(legends, rankedById, sort)
  const maxedCount = legends.filter((legend) => legend.level >= maximumLevel).length

  return (
    <section aria-labelledby="legends">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2 id="legends" className={sectionTitle}>
            Legends
          </h2>
          {maxedCount > 0 && (
            <span className="text-[0.8125rem] whitespace-nowrap text-soft tabular-nums">
              <span className="font-bold text-strong">{maxedCount}</span> at level 100
            </span>
          )}
        </div>
        <FilterSelect label="Sort" value={sort} options={legendSortOptions} onChange={setSort} />
      </div>
      <div className="mt-3">
        <TileGrid
          items={sorted}
          keyOf={(legend) => String(legend.legendId)}
          labelOf={(legend) => tileLabel(legend, placeOf(legend))}
          minimumTileRem={legendTileRem}
          collapsedRows={legendCollapsedRows}
          renderTile={(legend, isSelected) => (
            <LegendTile {...seenOf(legend)} value={tileValue(legend)} isSelected={isSelected} />
          )}
          renderCard={(legend) => <LegendCard {...seenOf(legend)} />}
          renderDetail={(legend, close) => <LegendExpanded {...seenOf(legend)} playerId={playerId} onClose={close} />}
        />
      </div>
    </section>
  )
}
