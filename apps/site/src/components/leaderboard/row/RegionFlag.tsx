import type { LeaderboardEntry } from '@brawltome/contracts'
import { HoverReveal } from '../../player/HoverReveal'
import { LargeRegionFlag, regionOption } from '../../regions'

export function RegionFlag({ region }: { region: LeaderboardEntry['region'] }) {
  const label = regionOption(region)?.label ?? region

  return (
    <span className="flex max-md:hidden">
      <HoverReveal label={label} trigger={<LargeRegionFlag region={region} />}>
        <span className="block px-2 py-1 text-sm font-medium whitespace-nowrap text-text">{label}</span>
      </HoverReveal>
    </span>
  )
}
