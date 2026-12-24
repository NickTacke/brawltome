import { useRef } from 'react'
import { holdPlace } from '../../match/page/player/hold-place'
import { lineGrid } from './line-grid'
import { lineHover } from './MatchLine'

type FoldLineProps = {
  matchCount: number
  // false while a match behind Show more may still belong to the run
  isWhole: boolean
  isOpen: boolean
  toggle: () => void
}

// the last line of a long run, which shows the rest of it or puts it away again
export function FoldLine({ matchCount, isWhole, isOpen, toggle }: FoldLineProps) {
  const button = useRef<HTMLButtonElement>(null)

  const topOf = () => button.current?.getBoundingClientRect().top ?? 0

  // the lines it puts away stand above it, so without this it would leave the visitor further down the page. a line
  // below the window can be pressed too, as it keeps the focus, and has no place there to hold
  function close() {
    if (topOf() >= window.innerHeight) {
      toggle()

      return
    }

    holdPlace(topOf, toggle)
  }

  const count = isWhole ? `All ${matchCount}` : `${matchCount}+`
  const spokenCount = isWhole ? undefined : `${matchCount} or more matches`

  return (
    <li>
      <button
        ref={button}
        type="button"
        aria-expanded={isOpen}
        aria-label={isOpen ? undefined : spokenCount}
        onClick={isOpen ? close : toggle}
        className={`${lineHover} h-11 w-[calc(100%+1rem)] text-left ${lineGrid}`}
      >
        <span />
        <span className="numeric flex h-full items-center justify-center bg-raised font-bold whitespace-nowrap text-strong">
          {isOpen ? 'Less' : count}
        </span>
        <span className="text-sm text-soft">{isOpen ? null : 'matches'}</span>
      </button>
    </li>
  )
}
