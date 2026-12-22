import type { FocusEvent, KeyboardEvent } from 'react'
import { useRef, useState } from 'react'
import type { FoundRow } from '../../../server/board-find'
import { findOnBoard } from '../../../server/board-find'
import { SearchField } from '../../search/SearchField'
import { movedIndex } from '../../search/search-keys'
import { useSlashFocus } from '../../search/use-slash-focus'
import { FindPanel } from './FindPanel'
import type { FindBoard } from './use-board-find'
import { useBoardFind } from './use-board-find'

const panelId = 'board-find-results'

type BoardFindProps = { board: FindBoard; onFind: (row: FoundRow) => void }

export function BoardFind({ board, onFind }: BoardFindProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [isOpen, setIsOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const answer = useBoardFind(board, query)
  const isPanelShown = isOpen && query.trim() !== ''

  useSlashFocus(inputRef)

  function moveHighlight(step: 1 | -1) {
    if (answer.rows.length > 0) {
      setActiveIndex(movedIndex(activeIndex, step, answer.rows.length))
    }
  }

  function type(text: string) {
    setQuery(text)
    setActiveIndex(0)
  }

  function close() {
    type('')
    setIsOpen(false)
    inputRef.current?.blur()
  }

  function open(row: FoundRow | undefined) {
    if (row) {
      close()
      onFind(row)
    }
  }

  // enter can come before the answer to the typed text. a failure shows in the panel, which asks the same
  async function openBestMatch() {
    const rows = await findOnBoard({ data: { ...board, text: query } }).catch(() => [])

    if (inputRef.current?.value === query) {
      open(rows[0])
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // enter also accepts a word that is still being composed, such as a japanese one
    if (event.nativeEvent.isComposing) {
      return
    }

    if (event.key === 'Escape') {
      close()
    }

    if (event.key === 'Enter' && answer.status === 'searching') {
      void openBestMatch()
    }

    if (event.key === 'Enter' && answer.status === 'done') {
      open(answer.rows[activeIndex])
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveHighlight(event.key === 'ArrowDown' ? 1 : -1)
    }
  }

  function closeWhenFocusLeaves(event: FocusEvent) {
    if (!rootRef.current?.contains(event.relatedTarget)) {
      close()
    }
  }

  return (
    <div ref={rootRef} onBlur={closeWhenFocusLeaves} className="relative z-40 w-full xl:w-80 2xl:w-96">
      <SearchField
        label="Find a player, a place or an Elo on this board"
        placeholder="Player, place or Elo"
        panelId={panelId}
        heightStyle="h-11"
        inputRef={inputRef}
        query={query}
        isOpen={isOpen}
        isPanelShown={isPanelShown}
        isSearching={answer.status === 'searching'}
        onQuery={type}
        onFocus={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
      />
      {isPanelShown && (
        <FindPanel
          id={panelId}
          answer={answer}
          query={query}
          activeIndex={activeIndex}
          onActive={setActiveIndex}
          onOpen={open}
        />
      )}
    </div>
  )
}
