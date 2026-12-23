import { useNavigate } from '@tanstack/react-router'
import type { FocusEvent, KeyboardEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { SearchField } from './SearchField'
import { SearchPanel } from './SearchPanel'
import type { SearchTarget } from './search-keys'
import { enterTarget, searchTerm } from './search-keys'
import { tabSearchReporter } from './tab-search-reporter'
import { usePageDim } from './use-page-dim'
import { useResultView } from './use-result-view'
import { useSearchResults } from './use-search-results'
import { useSlashFocus } from './use-slash-focus'

export function SearchBox() {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const answer = useSearchResults(query)
  const view = useResultView(answer.results)
  const isPanelShown = isOpen && searchTerm(query) !== null

  usePageDim(isOpen)
  useSlashFocus(inputRef)

  // keeps the highlighted row in sight when the arrow keys move past the panel's edge
  useEffect(() => {
    if (view.activeIndex < 0) {
      return
    }

    rootRef.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' })
  }, [view.activeIndex])

  function close() {
    setIsOpen(false)
    setQuery('')
    inputRef.current?.blur()
  }

  // a position counts the shown players first, then the guilds, like the arrow keys do
  function reportPick(position: number) {
    tabSearchReporter()?.selected(position, view.players)
  }

  function closeAfterPick(position: number) {
    reportPick(position)
    close()
  }

  function open({ kind, id }: SearchTarget) {
    close()

    const to = kind === 'player' ? '/player/$id' : '/guild/$id'

    void navigate({ to, params: { id: String(id) } })
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      close()
    }

    if (event.key === 'Enter') {
      const target = enterTarget(query, view.highlighted)

      // a typed brawlhalla id opens a player too, but picks no result
      if (view.highlighted) {
        reportPick(view.activeIndex)
      }

      if (target) {
        open(target)
      }
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return
    }

    event.preventDefault()
    view.move(event.key === 'ArrowDown' ? 1 : -1)
  }

  function closeWhenFocusLeaves(event: FocusEvent) {
    if (!rootRef.current?.contains(event.relatedTarget)) {
      close()
    }
  }

  return (
    // focus leaving any part of the search, field or result, closes it
    // blur bubbles up from the field and the result links
    <div ref={rootRef} onBlur={closeWhenFocusLeaves} className="relative z-50 mt-5 w-full max-w-xl">
      <SearchField
        label="Search players or guilds"
        placeholder="Search players or guilds..."
        panelId="search-results"
        inputRef={inputRef}
        query={query}
        isOpen={isOpen}
        isPanelShown={isPanelShown}
        isSearching={answer.status === 'searching'}
        onQuery={setQuery}
        onFocus={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
      />
      {isPanelShown && (
        <SearchPanel answer={answer} view={view} query={query} onOpen={closeAfterPick} onOpenId={close} />
      )}
    </div>
  )
}
