import { ChevronDown } from 'lucide-react'

type ShowMoreButtonProps = { isExpanded: boolean; onToggle: () => void; className: string }

export function ShowMoreButton({ isExpanded, onToggle, className }: ShowMoreButtonProps) {
  return (
    <div className={`flex justify-center ${className}`}>
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={onToggle}
        className="flex min-h-6 items-center gap-1.5 text-sm font-semibold text-soft transition-colors hover:text-strong"
      >
        {isExpanded ? 'Show less' : 'Show more'}
        <ChevronDown
          aria-hidden="true"
          className={`size-4 transition-transform duration-300 ease-out motion-reduce:transition-none ${isExpanded ? 'rotate-180' : ''}`}
        />
      </button>
    </div>
  )
}
