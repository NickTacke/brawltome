import { useState } from 'react'
import { columns, stackedSections, widePage } from '../overview-layout'
import { LegendPicks, WeaponPicks } from './PickSections'
import { RankSpread } from './RankSpread'
import { LadderTotals, RegionList, Standing, StatsHeading } from './StatsSide'
import type { RegionChoice } from './stats-data'

const startRating = 1500

const side =
  'min-w-0 divide-y divide-line/50 self-start [&>*]:py-5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0 xl:[@media(min-height:900px)]:sticky xl:top-10'

export function StatsPage() {
  const [region, setRegion] = useState<RegionChoice>('all')
  const [picked, setPicked] = useState(startRating)
  const [previewed, setPreviewed] = useState<number | null>(null)
  const rating = previewed ?? picked

  return (
    <div className={`${columns} ${widePage}`}>
      <aside className={side}>
        <StatsHeading />
        <LadderTotals region={region} />
        <Standing region={region} rating={rating} onRating={setPicked} />
        <RegionList region={region} onRegion={setRegion} />
      </aside>
      <div className={`min-w-0 ${stackedSections} xl:border-l xl:border-line/50 xl:pl-14`}>
        <RankSpread region={region} rating={rating} onPick={setPicked} onPreview={setPreviewed} />
        <LegendPicks region={region} />
        <WeaponPicks region={region} />
      </div>
    </div>
  )
}
