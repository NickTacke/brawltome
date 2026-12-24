import { useState } from 'react'
import { useFocusOnShow } from '../../use-focus-on-show'
import type { EsportsResult } from './esports-format'
import { bestFirst } from './finish-parts'
import { ResultRow } from './ResultRow'

const firstShown = 5
// a button that only brings one or two rows takes the room of a row itself
const fewestHidden = 3

export function ResultRows({ results }: { results: EsportsResult[] }) {
  const [isShowingAll, setIsShowingAll] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  // the button that brings the rest leaves with the click, and would take the focus along
  const firstNewRow = useFocusOnShow<HTMLLIElement>(isShowingAll)
  const hasMode = new Set(results.map(({ mode }) => mode)).size > 1
  const best = results.toSorted(bestFirst)
  const isShort = best.length < firstShown + fewestHidden
  const shown = isShowingAll || isShort ? best : best.slice(0, firstShown)
  const hiddenCount = best.length - shown.length

  return (
    <div className="mt-4">
      <ul aria-label="Results">
        {shown.map((result, index) => (
          <li
            key={result.id}
            ref={index === firstShown ? firstNewRow : undefined}
            tabIndex={-1}
            className="border-b border-line/40 last:border-b-0"
          >
            <ResultRow
              result={result}
              hasMode={hasMode}
              isOpen={result.id === openId}
              onToggle={() => setOpenId(result.id === openId ? null : result.id)}
            />
          </li>
        ))}
      </ul>
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setIsShowingAll(true)}
          className="mt-2 min-h-6 text-sm font-semibold text-soft transition-colors hover:text-strong"
        >
          {hiddenCount} more
        </button>
      )}
    </div>
  )
}
