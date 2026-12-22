import type { FoundRow } from '../../../server/board-find'
import { legendAvatarUrl } from '../../guild/legend-avatar-url'
import { entryPlayers } from '../../home/entry-players'
import { regionOption } from '../../regions'
import { HighlightedText } from '../../search/HighlightedText'
import { keepFieldFocus } from '../../search/keep-field-focus'
import { activeResultRowStyle, resultRowStyle } from '../../search/search-styles'
import { rowKey, teamName } from '../board-row'
import type { FindAnswer } from './use-board-find'

function FoundPlayers({ row }: { row: FoundRow }) {
  return (
    <span className="flex shrink-0 gap-0.5">
      {entryPlayers(row).map(({ brawlhallaId, name, bestLegendNameKey }) => (
        <img
          key={`${brawlhallaId}-${name}`}
          src={legendAvatarUrl(bestLegendNameKey ?? null)}
          alt=""
          className="size-8 rounded-md bg-raised object-cover object-top"
        />
      ))}
    </span>
  )
}

function FoundRowFacts({ row, query }: { row: FoundRow; query: string }) {
  const region = regionOption(row.region)

  return (
    <>
      <span className="min-w-7 shrink-0 text-left numeric text-sm text-soft">{row.standing}</span>
      <FoundPlayers row={row} />
      <span className="min-w-0 flex-1 truncate text-left font-semibold text-strong">
        <HighlightedText text={teamName(row)} query={query} />
      </span>
      <span title={region?.label} className="shrink-0">
        {region?.flag}
      </span>
      <span className="w-11 shrink-0 text-right numeric font-semibold text-strong">{row.rating}</span>
    </>
  )
}

type FindPanelProps = {
  id: string
  answer: FindAnswer
  query: string
  activeIndex: number
  onActive: (index: number) => void
  onOpen: (row: FoundRow) => void
}

function emptyText(status: FindAnswer['status']): string {
  if (status === 'failed') {
    return 'Search failed. Try again in a moment.'
  }

  return status === 'done' ? 'Not on this board' : 'Searching…'
}

export function FindPanel({ id, answer, query, activeIndex, onActive, onOpen }: FindPanelProps) {
  return (
    <div
      id={id}
      className="absolute inset-x-0 top-full overflow-hidden rounded-b-control border-x border-b border-soft/30 bg-ink shadow-xl"
    >
      {answer.rows.map((row, index) => (
        <button
          key={`${rowKey(row)}-${row.standing}`}
          type="button"
          tabIndex={-1}
          onPointerDown={keepFieldFocus}
          onMouseDown={keepFieldFocus}
          onClick={() => onOpen(row)}
          onPointerEnter={() => onActive(index)}
          className={`w-full ${resultRowStyle} ${index === activeIndex ? activeResultRowStyle : ''}`}
        >
          <FoundRowFacts row={row} query={query} />
        </button>
      ))}
      {answer.rows.length === 0 && (
        <p className="px-3 py-6 text-center text-sm text-soft">{emptyText(answer.status)}</p>
      )}
    </div>
  )
}
