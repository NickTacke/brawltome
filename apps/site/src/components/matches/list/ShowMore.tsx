import type { MatchPages } from './use-match-pages'

type ShowMoreProps = Pick<MatchPages, 'isLoading' | 'hasFailed' | 'showMore'>

// disabled while loading would drop the keyboard's place on the page, so the button only says it is
export function ShowMore({ isLoading, hasFailed, showMore }: ShowMoreProps) {
  const restingLabel = hasFailed ? 'Didn’t load, try again' : 'Show more'

  return (
    <div className="mt-2 flex justify-center">
      <button
        type="button"
        onClick={showMore}
        aria-disabled={isLoading}
        className="h-11 min-w-40 rounded-control bg-raised px-5 font-semibold text-strong transition-colors hover:bg-line aria-disabled:text-soft"
      >
        {isLoading ? 'Loading…' : restingLabel}
      </button>
    </div>
  )
}
