import type { SummaryPlayer } from '@brawltome/contracts'
import { Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { useRef } from 'react'
import { keepFieldFocus } from '../../../search/keep-field-focus'
import { SearchInput, searchHint } from './SearchInput'
import { SearchMenu } from './SearchMenu'
import { SearchSheet } from './SearchSheet'
import { SearchToken } from './SearchToken'
import type { SearchOption } from './search-option'
import { hasToken, withoutGroup } from './search-option'
import type { SearchMenuState } from './use-search-menu'
import { useSearchPanel } from './use-search-panel'
import { useSearchSheet } from './use-search-sheet'

type SearchFieldProps = {
  search: SearchMenuState
  players: SummaryPlayer[]
  picks: SearchOption[]
  onPicks: (picks: SearchOption[]) => void
  count: number
  // where the replay is in what is found, as a browser's own search says it
  counter: ReactNode
}

// the site's own search field, with room for what is picked
const fieldLook = 'flex min-h-10 min-w-0 flex-1 items-center gap-2 border bg-ink py-1.5 pr-3 pl-9 transition-colors'
const closedLook = 'rounded-control border-line focus-within:border-soft/50'
const openLook = 'rounded-t-control border-soft/30'

function SheetButton({ search, hint }: { search: SearchMenuState; hint: string }) {
  return (
    <button
      type="button"
      onClick={search.open}
      className="h-6 min-w-12 flex-1 cursor-pointer px-1.5 text-left text-[0.8125rem] text-soft"
    >
      {hint || <span className="sr-only">Search openings</span>}
    </button>
  )
}

// the way into the list: pressed, it shows what the match holds, and typing narrows that
export function SearchField({ search, players, picks, onPicks, count, counter }: SearchFieldProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const { isTouch, sheetRef } = useSearchSheet(search)
  const isPanelOpen = !isTouch && search.isOpen
  const { onBlur } = useSearchPanel(rootRef, search, isPanelOpen)
  const tokens = picks.filter(hasToken)
  const hint = tokens.length > 0 ? '' : searchHint

  const remove = (option: SearchOption) => {
    onPicks(withoutGroup(picks, option.group))

    // the token goes, so the field takes the focus it may have had
    if (isPanelOpen) {
      search.enter()
    }
  }

  return (
    <div ref={rootRef} onBlur={onBlur} className="relative flex min-w-0 flex-1">
      <div className={`${fieldLook} ${isPanelOpen ? openLook : closedLook}`}>
        <Search className="pointer-events-none absolute top-3 left-2.5 size-4 text-soft" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          {tokens.map((option) => (
            <SearchToken key={option.key} option={option} players={players} onRemove={() => remove(option)} />
          ))}
          {isTouch ? <SheetButton search={search} hint={hint} /> : <SearchInput search={search} placeholder={hint} />}
        </div>
        {counter}
      </div>
      {isTouch ? <SearchSheet ref={sheetRef} search={search} players={players} count={count} /> : null}
      {isPanelOpen ? (
        <div
          role="presentation"
          onMouseDown={keepFieldFocus}
          className="absolute inset-x-0 top-full z-20 max-h-[min(34rem,70vh)] overflow-y-auto overscroll-contain rounded-b-control border-x border-b border-soft/30 bg-ink shadow-xl [scrollbar-width:thin]"
        >
          <SearchMenu search={search} players={players} />
        </div>
      ) : null}
    </div>
  )
}
