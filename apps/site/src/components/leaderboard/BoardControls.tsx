import type { ReactNode } from 'react'
import { FilterSelect } from '../FilterSelect'
import type { BoardMode, BoardRegion } from '../home/home-filters'
import { bracketOptions } from '../home/home-filters'
import { regionOptions } from '../regions'

type BracketsProps = { mode: BoardMode; onMode: (mode: string) => void }

function Brackets({ mode, onMode }: BracketsProps) {
  return (
    <fieldset
      aria-label="Bracket"
      className="flex h-11 items-center gap-0.5 rounded-control border border-line p-1 max-sm:w-full"
    >
      {bracketOptions.map(({ value, label }) => {
        const isPicked = value === mode

        return (
          <button
            key={value}
            type="button"
            aria-pressed={isPicked}
            onClick={() => onMode(value)}
            className={`h-full rounded-md px-3.5 text-sm font-semibold whitespace-nowrap transition-colors max-sm:flex-1 max-sm:px-1 ${isPicked ? 'bg-raised text-strong' : 'text-soft hover:text-strong'}`}
          >
            {label}
          </button>
        )
      })}
    </fieldset>
  )
}

type BoardControlsProps = BracketsProps & {
  region: BoardRegion
  onRegion: (region: string) => void
  // null for a bracket without boards per legend
  legendPicker: ReactNode
  find: ReactNode
  range: ReactNode
}

// below a desktop the search takes a row of its own above the rest
export function BoardControls({ mode, region, onMode, onRegion, legendPicker, find, range }: BoardControlsProps) {
  return (
    <div className="mt-6 mb-4 flex flex-wrap items-center gap-3 max-sm:mt-4">
      <div className="max-xl:w-full xl:order-3 xl:ml-auto">{find}</div>
      <Brackets mode={mode} onMode={onMode} />
      <FilterSelect label="Region" isLabelHidden isBoxed value={region} options={regionOptions} onChange={onRegion} />
      {legendPicker}
      {/* with a legend picker there is no room left beside it on a phone, so the pages get a row of their own */}
      <div className={`ml-auto empty:hidden xl:order-4 xl:ml-0 ${legendPicker ? 'max-sm:grow' : ''}`}>{range}</div>
    </div>
  )
}
