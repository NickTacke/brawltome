import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { dropFocusBeforePress } from '../drop-focus-before-press'
import { knownLegendKeys, legendAvatarUrl } from '../guild/legend-avatar-url'
import { legendDisplayName } from '../home/legend-display-name'
import { useFilterSelect } from '../use-filter-select'

const noLegend = 'all'
const noLegendLabel = 'All legends'

// matches sm:grid-cols-9 on the grid, a phone has no arrow keys
const gridColumns = 9

type LegendPickerProps = { legend: string | undefined; onLegend: (legend: string | undefined) => void }

function LegendPicture({ legend }: { legend: string }) {
  return <img src={legendAvatarUrl(legend)} alt="" className="size-full object-cover object-top" />
}

export function LegendPicker({ legend, onLegend }: LegendPickerProps) {
  const [pointedAt, setPointedAt] = useState<string | null>(null)

  const { isOpen, rootRef, panelRef, triggerRef, toggle, handleKeyDown, select } = useFilterSelect(
    gridColumns,
    (picked: string) => {
      setPointedAt(null)
      onLegend(picked === noLegend ? undefined : picked)
    },
  )

  const label = legend ? legendDisplayName(legend) : noLegendLabel
  const named = pointedAt ?? legend

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Legend: ${label}`}
        aria-expanded={isOpen}
        onPointerDown={dropFocusBeforePress}
        onClick={toggle}
        onKeyDown={handleKeyDown}
        className={`flex h-11 items-center gap-2 rounded-control border border-line pr-3 text-sm font-semibold whitespace-nowrap text-soft transition-colors hover:text-strong aria-expanded:text-strong ${legend ? 'pl-1.5' : 'pl-3'}`}
      >
        {legend && (
          <span className="size-8 overflow-hidden rounded-md bg-raised">
            <LegendPicture legend={legend} />
          </span>
        )}
        {label}
        <ChevronDown
          className={`size-4 opacity-70 transition-transform ${isOpen ? '-translate-y-px rotate-180' : 'translate-y-px'}`}
          aria-hidden="true"
        />
      </button>
      {isOpen && (
        <div
          ref={panelRef}
          className="absolute top-full left-0 z-50 mt-1 max-h-[calc(100dvh-1rem)] w-max overflow-y-auto rounded-control border border-line bg-ink p-3 shadow-xl"
        >
          <div className="mb-2.5 flex items-center justify-between gap-4 text-sm font-semibold">
            <span aria-hidden="true" className="text-strong">
              {named ? legendDisplayName(named) : 'Pick a legend'}
            </span>
            {legend && (
              <button
                type="button"
                onClick={(event) => select(event, noLegend)}
                onKeyDown={handleKeyDown}
                className="text-soft transition-colors hover:text-strong"
              >
                {noLegendLabel}
              </button>
            )}
          </div>
          <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-9">
            {[...knownLegendKeys].map((key) => (
              <button
                key={key}
                type="button"
                aria-label={legendDisplayName(key)}
                aria-current={key === legend ? 'true' : undefined}
                onPointerEnter={() => setPointedAt(key)}
                onPointerLeave={() => setPointedAt(null)}
                onFocus={() => setPointedAt(key)}
                onBlur={() => setPointedAt(null)}
                onClick={(event) => select(event, key)}
                onKeyDown={handleKeyDown}
                className={`size-10 overflow-hidden rounded-md bg-raised transition-[filter] hover:brightness-125 ${key === legend ? 'ring-2 ring-primary' : ''}`}
              >
                <LegendPicture legend={key} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
