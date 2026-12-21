import { FilterSelect } from '../FilterSelect'
import { regionOptions } from '../regions'
import type { RankedRegion } from './regions'
import { statsRegions } from './regions'
import type { RegionChoice } from './stats-data'

export function RegionSelect({
  region,
  onRegion,
  regions = statsRegions,
}: {
  region: RegionChoice
  onRegion: (region: RegionChoice) => void
  regions?: readonly RankedRegion[]
}) {
  const options = regionOptions.filter(({ value }) => value === 'all' || regions.some((name) => name === value))

  return <FilterSelect label="Region" isLabelHidden value={region} options={options as never} onChange={onRegion} />
}
