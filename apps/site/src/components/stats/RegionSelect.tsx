import { FilterSelect } from '../FilterSelect'
import { regionOptions } from '../regions'
import type { RankedRegion } from './regions'

export type RegionChoice = RankedRegion | 'all'

export function RegionSelect({ region, onRegion }: { region: RegionChoice; onRegion: (region: RegionChoice) => void }) {
  return (
    <FilterSelect label="Region" isLabelHidden value={region} options={regionOptions as never} onChange={onRegion} />
  )
}
