import type { FocusEvent, KeyboardEvent } from 'react'
import { useRef, useState } from 'react'
import { SearchField } from '../../search/SearchField'
import { movedIndex } from '../../search/search-keys'
import { useSlashFocus } from '../../search/use-slash-focus'
import type { FoundRowView } from './FindPanel'
import { FindPanel } from './FindPanel'
import type { FindOnBoard } from './use-board-find'
import { useBoardFind } from './use-board-find'

const panelId = 'board-find-results'

type BoardFindProps<Row> = FoundRowView<Row> & {
  label: string
  placeholder: string
  find: FindOnBoard<Row>
  onFind: (row: Row) => void
}

export function BoardFind<Row>({ label, placeholder, find, onFind, ...view }: BoardFindProps<Row>) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [isOpen, setIsOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const answer = useBoardFind(find, query)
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

  function open(row: Row | undefined) {
    if (row) {
      close()
      onFind(row)
    }
  }

  // enter can come before the answer to the typed text. a failure shows in the panel, which asks the same
  async function openBestMatch() {
    const rows = await find(query).catch(() => [])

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
        label={label}
        placeholder={placeholder}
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
          {...view}
        />
      )}
    </div>
  )
}
