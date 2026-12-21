import { useState } from 'react'
import { FilterSelect } from '../FilterSelect'
import { formatCompact } from '../player/player-format'
import { regionOptions } from '../regions'
import { HoursSection } from './HoursSection'
import { LegendsSection } from './LegendsSection'
import { ladderOf, sum } from './ladder'
import { RanksSection } from './RanksSection'
import type { RegionChoice } from './stats-data'
import { stats } from './stats-data'

const widePage = 'xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2'

const seasonStart = 'December 16'

function playersIn(region: RegionChoice): number {
  return sum(ladderOf('1v1', region).players)
}

const regionsBySize = regionOptions
  .map((option) => ({ ...option, players: playersIn(option.value) }))
  .sort((left, right) => right.players - left.players)
  .map(({ players, ...option }) => ({ ...option, detail: formatCompact(players) }))

export function StatsPage() {
  const [region, setRegion] = useState<RegionChoice>('all')

  return (
    <div className={widePage}>
      <h1 className="pr-11 text-3xl font-bold tracking-tight text-strong sm:text-5xl md:pr-0">Season {stats.season}</h1>
      <div className="mt-4 mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="numeric text-soft">Ranked since {seasonStart}</p>
        <FilterSelect label="Region" value={region} options={regionsBySize} onChange={setRegion} />
      </div>
      <RanksSection region={region} />
      <LegendsSection region={region} />
      <HoursSection region={region} onRegion={setRegion} />
    </div>
  )
}
