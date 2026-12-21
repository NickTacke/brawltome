import { useState } from 'react'
import { HoursSection } from './HoursSection'
import { LegendsSection } from './LegendsSection'
import { RanksSection } from './RanksSection'
import { RegionTabs } from './RegionTabs'
import type { RegionChoice } from './stats-data'
import { stats } from './stats-data'

const widePage = 'xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2'

export function StatsPage() {
  const [region, setRegion] = useState<RegionChoice>('all')

  return (
    <div className={widePage}>
      <h1 className="text-3xl font-bold tracking-tight text-strong">
        Season {stats.season} <span className="text-soft">so far</span>
      </h1>
      <div className="mt-4 mb-4">
        <RegionTabs region={region} onRegion={setRegion} />
      </div>
      <RanksSection region={region} />
      <LegendsSection region={region} />
      <HoursSection region={region} onRegion={setRegion} />
    </div>
  )
}
