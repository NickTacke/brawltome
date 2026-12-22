import type { ReactNode } from 'react'
import { keepFieldFocus } from '../../search/keep-field-focus'
import { activeResultRowStyle, resultRowStyle } from '../../search/search-styles'
import type { FindAnswer } from './use-board-find'

export type FoundRowView<Row> = {
  rowKey: (row: Row) => string
  renderRow: (row: Row, query: string) => ReactNode
}

type FindPanelProps<Row> = FoundRowView<Row> & {
  id: string
  answer: FindAnswer<Row>
  query: string
  activeIndex: number
  onActive: (index: number) => void
  onOpen: (row: Row) => void
}

function emptyText(status: FindAnswer<unknown>['status']): string {
  if (status === 'failed') {
    return 'Search failed. Try again in a moment.'
  }

  return status === 'done' ? 'Not on this board' : 'Searching…'
}

export function FindPanel<Row>({
  id,
  answer,
  query,
  activeIndex,
  rowKey,
  renderRow,
  onActive,
  onOpen,
}: FindPanelProps<Row>) {
  return (
    <div
      id={id}
      className="absolute inset-x-0 top-full overflow-hidden rounded-b-control border-x border-b border-soft/30 bg-ink shadow-xl"
    >
      {answer.rows.map((row, index) => (
        <button
          key={rowKey(row)}
          type="button"
          tabIndex={-1}
          onPointerDown={keepFieldFocus}
          onMouseDown={keepFieldFocus}
          onClick={() => onOpen(row)}
          onPointerEnter={() => onActive(index)}
          className={`w-full ${resultRowStyle} ${index === activeIndex ? activeResultRowStyle : ''}`}
        >
          {renderRow(row, query)}
        </button>
      ))}
      {answer.rows.length === 0 && (
        <p className="px-3 py-6 text-center text-sm text-soft">{emptyText(answer.status)}</p>
      )}
    </div>
  )
}
