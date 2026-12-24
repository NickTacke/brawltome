import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { pauseScrollAnchoring } from '../../scroll-anchoring'
import { useFocusOnShow } from '../../use-focus-on-show'
import type { EsportsResult } from './esports-format'
import { bestFirst } from './finish-parts'
import { MoreRow } from './MoreRow'
import { ResultRow } from './ResultRow'

const firstShown = 5
// a button that only brings one or two rows takes the room of a row itself
const fewestHidden = 3

export function ResultRows({ results }: { results: EsportsResult[] }) {
  const [isShowingAll, setIsShowingAll] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const firstNewRow = useFocusOnShow<HTMLLIElement>(isShowingAll)
  const hasMode = new Set(results.map(({ mode }) => mode)).size > 1
  const best = results.toSorted(bestFirst)
  const isShort = best.length < firstShown + fewestHidden
  const shown = isShowingAll || isShort ? best : best.slice(0, firstShown)

  function toggleAll() {
    pauseScrollAnchoring()
    flushSync(() => setIsShowingAll(!isShowingAll))

    // a long list that folds would leave the page somewhere below it
    if (isShowingAll) {
      list.current?.scrollIntoView({ block: 'nearest' })
    }
  }

  return (
    <div ref={list} className="mt-4 scroll-my-20">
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
      {!isShort && <MoreRow hiddenCount={best.length - firstShown} isShowingAll={isShowingAll} onToggle={toggleAll} />}
    </div>
  )
}
