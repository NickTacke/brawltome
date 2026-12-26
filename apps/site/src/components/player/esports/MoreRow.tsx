import { ChevronDown } from 'lucide-react'
import { chevronLook, placeCellLook, rowLook } from './row-look'

type MoreRowProps = {
  hiddenCount: number
  isShowingAll: boolean
  onToggle: () => void
}

// the last line of the results, on the same columns
export function MoreRow({ hiddenCount, isShowingAll, onToggle }: MoreRowProps) {
  return (
    <button
      type="button"
      aria-expanded={isShowingAll}
      aria-label={isShowingAll ? undefined : `Show ${hiddenCount} more`}
      onClick={onToggle}
      className={`${rowLook} group cursor-pointer border-t border-line/40 transition-colors hover:bg-white/[0.04] focus-visible:-outline-offset-2`}
    >
      <span
        className={`${placeCellLook} text-soft transition-colors group-hover:text-strong group-focus-visible:text-strong ${isShowingAll ? '' : 'bg-white/[0.04]'}`}
      >
        {isShowingAll ? null : `+${hiddenCount}`}
      </span>
      <span className="flex-1 font-semibold text-strong">{isShowingAll ? 'Show less' : 'more'}</span>
      <ChevronDown aria-hidden="true" className={`${chevronLook} ${isShowingAll ? 'rotate-180' : ''}`} />
    </button>
  )
}
