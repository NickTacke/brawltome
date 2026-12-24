import type { FocusEvent, UIEvent } from 'react'
import { useRef, useState } from 'react'
import type { ChartLine } from './chart-lines'
import { bestLine, hasGraph } from './chart-lines'
import { SeasonFacts, seasonRow, seasonWords } from './SeasonFacts'
import { usePressOutside } from './use-press-outside'
import { useRestingPoint } from './use-resting-point'

type SeasonRowProps = { line: ChartLine; isBest: boolean; isSelected: boolean; onClick: () => void }

function SeasonRow({ line, isBest, isSelected, onClick }: SeasonRowProps) {
  const isOpening = hasGraph(line)
  const look = isOpening ? 'cursor-pointer hover:bg-raised/50' : 'cursor-default'

  return (
    <button
      type="button"
      aria-label={seasonWords({ line, isBest })}
      aria-pressed={isOpening ? isSelected : undefined}
      onClick={onClick}
      className={`${seasonRow} transition-colors focus-visible:-outline-offset-2 ${isSelected ? 'cursor-pointer bg-raised' : look}`}
    >
      <SeasonFacts line={line} isBest={isBest} />
    </button>
  )
}

// with more seasons the button to the older ones takes the place of the last row
const mostRows = 5
const rowsWithButton = mostRows - 1

function useOlderSeasons(count: number) {
  const listElement = useRef<HTMLUListElement>(null)
  const [hiddenCount, setHiddenCount] = useState(count - rowsWithButton)

  function followScroll({ currentTarget }: UIEvent<HTMLElement>) {
    const { scrollTop, clientHeight, scrollHeight } = currentTarget

    setHiddenCount(count - Math.round(((scrollTop + clientHeight) / scrollHeight) * count))
  }

  function scrollOn() {
    const list = listElement.current

    if (hiddenCount > 0) {
      list?.scrollBy({ top: list.clientHeight, behavior: 'smooth' })
    } else {
      list?.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  return { listElement, hiddenCount, followScroll, scrollOn }
}

function olderLabel(hiddenCount: number): string {
  if (hiddenCount <= 0) {
    return 'Back to the newest'
  }

  return `${hiddenCount} older ${hiddenCount === 1 ? 'season' : 'seasons'}`
}

// a clicked row gets its focus back with the window, with no mouse on it
function isKeyboardFocus({ target }: FocusEvent<HTMLElement>): boolean {
  return target.matches(':focus-visible')
}

type SeasonListProps = {
  lines: ChartLine[]
  selected: ChartLine
  isPointing: boolean
  onSelect: (id: string) => void
  // the one the mouse or the keyboard is on, null when it leaves
  onPoint: (id: string | null) => void
}

// beside the graph, and under it on a phone
export function SeasonList({ lines, selected, isPointing, onSelect, onPoint }: SeasonListProps) {
  const { listElement, hiddenCount, followScroll, scrollOn } = useOlderSeasons(lines.length)
  const point = useRestingPoint(onPoint)
  const element = usePressOutside(isPointing, () => onPoint(null))
  const best = bestLine(lines)
  const hasButton = lines.length > mostRows

  // a finger can't rest on a row, so a tap points at it too
  function open(line: ChartLine) {
    onPoint(line.id)

    if (hasGraph(line)) {
      onSelect(line.id)
    }
  }

  return (
    <div ref={element} className="w-72 shrink-0 @max-[50rem]:w-60 @max-[36rem]:w-full">
      <ul
        ref={listElement}
        aria-label="Seasons"
        onScroll={followScroll}
        onPointerLeave={({ pointerType }) => pointerType === 'mouse' && point(null)}
        onBlur={() => point(null)}
        className={
          hasButton
            ? 'h-56 snap-y snap-mandatory overflow-y-auto [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin]'
            : ''
        }
      >
        {lines.map((line) => (
          <li
            key={line.id}
            className="snap-start"
            onPointerEnter={({ pointerType }) => pointerType === 'mouse' && point(line.id)}
            onFocus={(event) => isKeyboardFocus(event) && point(line.id)}
          >
            <SeasonRow line={line} isBest={line === best} isSelected={line === selected} onClick={() => open(line)} />
          </li>
        ))}
      </ul>
      {hasButton && (
        <button
          type="button"
          onClick={scrollOn}
          className="h-14 w-full cursor-pointer text-xs font-semibold text-soft transition-colors hover:text-strong"
        >
          {olderLabel(hiddenCount)}
        </button>
      )}
    </div>
  )
}

// where no season has a graph for a list to stand beside
export function SeasonStrip({ lines }: { lines: ChartLine[] }) {
  const best = bestLine(lines)

  return (
    <ul aria-label="Seasons" className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(0,18rem))] gap-x-10">
      {lines.map((line) => (
        <li key={line.id} className={seasonRow}>
          <SeasonFacts line={line} isBest={line === best} />
        </li>
      ))}
    </ul>
  )
}
