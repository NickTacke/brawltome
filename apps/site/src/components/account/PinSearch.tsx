import type { FocusEvent, KeyboardEvent } from 'react'
import { useRef, useState } from 'react'
import { SearchField } from '../search/SearchField'
import { movedIndex, searchTerm } from '../search/search-keys'
import { useSearchResults } from '../search/use-search-results'
import { PinChoices } from './PinChoices'
import type { PinChoice, Taken } from './pin-choices'
import { enterChoice, pinChoices } from './pin-choices'

type PinSearchProps = { taken: Taken; isBusy: boolean; onPin: (brawlhallaId: number) => void }

// finds a player by name or id and pins them, without leaving the page. reads only after typing, never on hover
export function PinSearch({ taken, isBusy, onPin }: PinSearchProps) {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const answer = useSearchResults(query)
  // a new answer starts with nothing highlighted
  const [active, setActive] = useState({ results: answer.results, index: -1 })
  const activeIndex = active.results === answer.results ? active.index : -1
  // a typed id gets its own row only once the search has answered without it
  const choices = pinChoices(answer.results.players, answer.status === 'done' ? query : '', taken)
  const isPanelShown = isOpen && searchTerm(query) !== null

  function pin({ brawlhallaId }: PinChoice) {
    setQuery('')
    onPin(brawlhallaId)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setQuery('')
    }

    if (event.key === 'Enter') {
      const choice = isBusy ? null : enterChoice(choices, activeIndex, query)

      if (choice) {
        pin(choice)
      }
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return
    }

    event.preventDefault()

    const step = event.key === 'ArrowDown' ? 1 : -1

    setActive({ results: answer.results, index: movedIndex(activeIndex, step, choices.length) })
  }

  function closeWhenFocusLeaves(event: FocusEvent) {
    if (!rootRef.current?.contains(event.relatedTarget)) {
      setIsOpen(false)
    }
  }

  return (
    <div ref={rootRef} onBlur={closeWhenFocusLeaves} className="relative">
      <SearchField
        label="Pin a player"
        placeholder="Pin a player by name or ID..."
        panelId="pin-choices"
        heightStyle="h-11"
        hasSlashHint={false}
        inputRef={inputRef}
        query={query}
        isOpen={isOpen}
        isPanelShown={isPanelShown}
        isSearching={answer.status === 'searching' || isBusy}
        onQuery={setQuery}
        onFocus={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
      />
      {isPanelShown && (
        <PinChoices
          answer={answer}
          choices={choices}
          query={query}
          activeIndex={activeIndex}
          isBusy={isBusy}
          onPin={pin}
        />
      )}
    </div>
  )
}
