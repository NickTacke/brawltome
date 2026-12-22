import type { leaderboardPageInputSchema } from '@brawltome/contracts'
import type { z } from 'zod'
import type { FilterOption } from './FilterSelect'

type LeaderboardRegion = z.infer<typeof leaderboardPageInputSchema>['region']

function Flag({ code }: { code: string }) {
  return (
    <img
      src={`/images/flags/${code}.svg`}
      alt=""
      className="h-[1.125rem] w-6 shrink-0 rounded-[0.125rem] object-cover"
    />
  )
}

// both coasts share a flag, so a corner badge tells them apart
function UsFlag({ side }: { side: 'E' | 'W' }) {
  return (
    <span className="relative block h-[1.125rem] w-6 shrink-0">
      <img src="/images/flags/us.svg" alt="" className="size-full rounded-[0.125rem] object-cover" />
      <span className="absolute -right-1.5 -bottom-1.5 flex size-4 items-center justify-center rounded-[0.1875rem] bg-ink text-[0.6875rem] leading-none font-bold text-strong ring-1 ring-line">
        {side}
      </span>
    </span>
  )
}

const flagCodes: Record<Exclude<LeaderboardRegion, 'all'>, string> = {
  'US-E': 'us',
  'US-W': 'us',
  EU: 'eu',
  SEA: 'sg',
  AUS: 'au',
  BRZ: 'br',
  JPN: 'jp',
  ME: 'bh',
  SA: 'za',
}

const coasts: Partial<Record<LeaderboardRegion, string>> = { 'US-E': 'E', 'US-W': 'W' }

// beside a portrait. large enough for the coast's letter to sit inside the flag, on the flag's own blue
export function LargeRegionFlag({ region }: { region: Exclude<LeaderboardRegion, 'all'> }) {
  const coast = coasts[region]

  return (
    <span className="relative block h-6 w-8 shrink-0 overflow-hidden rounded-sm">
      <img src={`/images/flags/${flagCodes[region]}.svg`} alt="" className="size-full object-cover" />
      {coast && (
        <span className="absolute right-0 bottom-0 flex size-3.5 items-center justify-center rounded-tl-sm bg-[#1b2c5c] text-[0.6875rem] leading-none font-bold text-strong">
          {coast}
        </span>
      )}
    </span>
  )
}

function GlobalGlobe() {
  return (
    <span className="flex h-[1.125rem] w-6 shrink-0 items-center justify-center">
      <img src="/images/flags/globe-world.svg" alt="" className="size-5" />
    </span>
  )
}

export const regionOptions: Array<FilterOption<LeaderboardRegion>> = [
  { value: 'all', label: 'Global', flag: <GlobalGlobe /> },
  { value: 'US-E', label: 'US East', flag: <UsFlag side="E" /> },
  { value: 'US-W', label: 'US West', flag: <UsFlag side="W" /> },
  { value: 'EU', label: 'Europe', flag: <Flag code="eu" /> },
  { value: 'SEA', label: 'Southeast Asia', flag: <Flag code="sg" /> },
  { value: 'AUS', label: 'Australia', flag: <Flag code="au" /> },
  { value: 'BRZ', label: 'Brazil', flag: <Flag code="br" /> },
  { value: 'JPN', label: 'Japan', flag: <Flag code="jp" /> },
  { value: 'ME', label: 'Middle East', flag: <Flag code="bh" /> },
  { value: 'SA', label: 'South Africa', flag: <Flag code="za" /> },
]

export function regionOption(region: string | null): (typeof regionOptions)[number] | undefined {
  return regionOptions.find((option) => option.value === region)
}
