import { useState } from 'react'
import { FilterSelect } from '../FilterSelect'
import { BetaMark } from '../page-stage'
import { ClimbersSection } from './ClimbersSection'
import { HoursSection } from './HoursSection'
import { LegendsSection } from './LegendsSection'
import { RanksSection } from './RanksSection'
import type { RegionChoice } from './stats-data'
import { regionsBySize, stats } from './stats-data'

const widePage = 'xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2'
const seasonStart = 'December 16'

export function StatsPage() {
  const [region, setRegion] = useState<RegionChoice>('all')

  return (
    <div className={widePage}>
      <div className="flex items-center gap-2.5 pr-11 sm:gap-4 md:pr-0">
        <h1 className="text-3xl font-bold tracking-tight text-strong sm:text-5xl">Season {stats.season}</h1>
        <BetaMark />
      </div>
      <div className="mt-3 mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="text-soft">Ranked since {seasonStart}</p>
        <FilterSelect label="Region" value={region} options={regionsBySize} onChange={setRegion} />
      </div>
      <RanksSection region={region} />
      <LegendsSection region={region} />
      <div className="grid xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:gap-x-14">
        <HoursSection region={region} />
        <ClimbersSection region={region} />
      </div>
    </div>
  )
}
