import { Link } from '@tanstack/react-router'
import { skeletonBarStyle } from '../table-styles'
import { keepFieldFocus } from './keep-field-focus'
import { SearchResultList } from './SearchResultList'
import { typedPlayerId } from './search-keys'
import { activeResultRowStyle, resultRowStyle } from './search-styles'
import type { ResultView } from './use-result-view'
import type { SearchAnswer } from './use-search-results'

type SearchPanelProps = {
  answer: SearchAnswer
  view: ResultView
  query: string
  onOpen: (position: number) => void
  onOpenId: () => void
}

const loadingNameWidths = ['w-32', 'w-24', 'w-40']

export function SearchLoadingRows() {
  return (
    <div aria-busy="true">
      {loadingNameWidths.map((nameWidth) => (
        <div key={nameWidth} className="flex h-12 items-center justify-between gap-3 px-3 even:bg-black/[0.05]">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="size-8 shrink-0 animate-pulse rounded-md bg-white/[0.06]" />
            <span className={`${skeletonBarStyle} ${nameWidth}`} />
          </div>
          <span className={`${skeletonBarStyle} w-11`} />
        </div>
      ))}
    </div>
  )
}

export function SearchMessage({ text }: { text: string }) {
  return <p className="px-3 py-6 text-center text-sm text-soft">{text}</p>
}

type UnknownPlayerRowProps = { playerId: number; isActive: boolean; onOpen: () => void }

// a player the search doesn't know yet still has a page, enter opens it too
function UnknownPlayerRow({ playerId, isActive, onOpen }: UnknownPlayerRowProps) {
  return (
    <Link
      to="/player/$id"
      params={{ id: String(playerId) }}
      onMouseDown={keepFieldFocus}
      onClick={onOpen}
      className={`${resultRowStyle} ${isActive ? activeResultRowStyle : ''}`}
    >
      <span className="font-semibold text-strong">Open player {playerId}</span>
    </Link>
  )
}

function PanelBody({ answer, view, query, onOpen }: Omit<SearchPanelProps, 'onOpenId'>) {
  const { status, results } = answer
  const hasResults = results.players.length + results.guilds.length > 0

  if (status === 'failed') {
    return <SearchMessage text="Search failed. Try again in a moment." />
  }

  if (hasResults) {
    return <SearchResultList view={view} query={query} onOpen={onOpen} />
  }

  // an id gets its row below instead
  if (status === 'done' && typedPlayerId(query) !== null) {
    return null
  }

  if (status === 'done') {
    return <SearchMessage text="No results" />
  }

  return <SearchLoadingRows />
}

function PanelFooter({ answer, view, query, onOpenId }: Omit<SearchPanelProps, 'onOpen'>) {
  const playerId = typedPlayerId(query)

  if (playerId === null) {
    return (
      <p className="border-t border-line/40 px-3 py-2 text-center text-xs text-soft">
        Not found? Type a Brawlhalla ID instead
      </p>
    )
  }

  const isListed = answer.results.players.some((player) => player.brawlhallaId === playerId)

  if (isListed || answer.status === 'searching') {
    return null
  }

  // enter opens this one until the arrow keys pick another
  return <UnknownPlayerRow playerId={playerId} isActive={view.highlighted === undefined} onOpen={onOpenId} />
}

export function SearchPanel({ onOpen, onOpenId, ...props }: SearchPanelProps) {
  return (
    <div
      id="search-results"
      className="absolute top-full right-0 left-0 overflow-hidden rounded-b-control border-x border-b border-soft/30 bg-ink shadow-xl"
    >
      <PanelBody {...props} onOpen={onOpen} />
      <PanelFooter {...props} onOpenId={onOpenId} />
    </div>
  )
}
