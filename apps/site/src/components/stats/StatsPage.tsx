import { useMemo, useState } from 'react'
import type { StatsPageData } from '../../server/load-stats'
import { FilterSelect } from '../FilterSelect'
import { WipBadge } from '../page-stage'
import { ClimbersSection } from './ClimbersSection'
import { HoursSection } from './HoursSection'
import { LegendsSection } from './LegendsSection'
import { RanksSection } from './RanksSection'
import type { RegionChoice } from './stats-regions'
import { regionsBySize } from './stats-regions'

const widePage = 'xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2'

// a season starts at one moment for everyone, and the server has to write the same day as the browser
const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })

export function StatsPage({ ladders, legends, hours, climbers }: StatsPageData) {
  const [region, setRegion] = useState<RegionChoice>('all')
  const regions = useMemo(() => regionsBySize(ladders), [ladders])
  const hasHours = hours !== null && hours.regions.length > 0
  const regionsWithClimbers = climbers?.filter((ranked) => ranked.climbers.length > 0) ?? []
  const hasClimbers = regionsWithClimbers.length > 0
  const dayStyle = hasHours && hasClimbers ? 'xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:gap-x-14' : ''

  return (
    <div className={widePage}>
      <div className="flex items-center gap-2.5 pr-11 sm:gap-4 md:pr-0">
        <h1 className="text-3xl font-bold tracking-tight text-strong sm:text-5xl">Season {ladders.season}</h1>
        <WipBadge />
      </div>
      <div className="mt-3 mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="text-soft">Ranked since {dayFormat.format(new Date(ladders.startsAt))}</p>
        <FilterSelect label="Region" value={region} options={regions} onChange={setRegion} />
      </div>
      <RanksSection ladders={ladders} region={region} />
      {legends && <LegendsSection season={legends} region={region} />}
      <div className={`grid ${dayStyle}`}>
        {hasHours && <HoursSection hours={hours} regions={regions} region={region} />}
        {hasClimbers && <ClimbersSection climbers={regionsWithClimbers} region={region} />}
      </div>
    </div>
  )
}
