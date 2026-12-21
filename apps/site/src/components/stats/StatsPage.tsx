import { useState } from 'react'
import { FilterSelect } from '../FilterSelect'
import { regionOptions } from '../regions'
import { GamesPlayed } from './GamesPlayed'
import { LadderSpread } from './LadderSpread'
import { LegendPanel } from './LegendPanel'
import { LegendWall } from './LegendWall'
import { Movers } from './Movers'
import { OneTricks } from './OneTricks'
import { RegionClock } from './RegionClock'
import type { RegionChoice } from './stats-data'
import { legendByKey, stats } from './stats-data'
import { WeaponBars } from './WeaponBars'

const widePage = 'xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2'

const board = 'mt-6 grid gap-x-14 gap-y-10 xl:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] [&>*]:min-w-0'

export function StatsPage() {
  const [region, setRegion] = useState<RegionChoice>('all')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const selected = selectedKey === null ? undefined : legendByKey.get(selectedKey)
  const toggleLegend = (key: string) => setSelectedKey(key === selectedKey ? null : key)

  return (
    <div className={widePage}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-strong">
          Season {stats.season} <span className="text-soft">so far</span>
        </h1>
        <FilterSelect
          label="Region"
          isLabelHidden
          value={region}
          options={regionOptions}
          onChange={(value) => setRegion(value as RegionChoice)}
        />
      </div>
      <div className={board}>
        <LadderSpread region={region} />
        <RegionClock region={region} onRegion={setRegion} />
        <LegendWall region={region} selectedKey={selectedKey} onSelect={toggleLegend} />
        {selected ? (
          <LegendPanel legend={selected} region={region} onClose={() => setSelectedKey(null)} />
        ) : (
          <Movers region={region} onSelect={toggleLegend} />
        )}
        <WeaponBars region={region} selectedKey={selectedKey} onSelect={toggleLegend} />
        <div className="space-y-10">
          <OneTricks region={region} onSelect={toggleLegend} />
          <GamesPlayed region={region} />
        </div>
      </div>
    </div>
  )
}
