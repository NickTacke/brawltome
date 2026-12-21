import { formatCompact } from '../player/player-format'
import { regionOption, regionOptions } from '../regions'
import { ladderOf, sum } from './ladder'
import type { RegionChoice } from './stats-data'

const regions = regionOptions
  .map(({ value }) => ({ region: value, players: sum(ladderOf('1v1', value).players) }))
  .sort((left, right) => right.players - left.players)

export function RegionTabs({ region, onRegion }: { region: RegionChoice; onRegion: (region: RegionChoice) => void }) {
  return (
    <fieldset
      aria-label="Region"
      className="-mx-2 flex overflow-x-auto [scrollbar-width:none] max-sm:pb-1 xl:justify-between"
    >
      {regions.map((entry) => {
        const isSelected = entry.region === region

        return (
          <button
            key={entry.region}
            type="button"
            aria-pressed={isSelected}
            title={regionOption(entry.region)?.label}
            onClick={() => onRegion(entry.region)}
            className={`flex shrink-0 items-center gap-2.5 rounded-control px-2.5 py-1.5 text-left transition-colors ${isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'}`}
          >
            {regionOption(entry.region)?.flag}
            <span className={`text-sm font-semibold whitespace-nowrap ${isSelected ? 'text-strong' : 'text-text'}`}>
              {entry.region === 'all' ? 'Global' : entry.region}
            </span>
            <span className="numeric hidden text-[0.8125rem] text-soft min-[1650px]:inline">
              {formatCompact(entry.players)}
            </span>
          </button>
        )
      })}
    </fieldset>
  )
}
