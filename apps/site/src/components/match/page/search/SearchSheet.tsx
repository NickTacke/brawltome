import type { SummaryPlayer } from '@brawltome/contracts'
import { Search } from 'lucide-react'
import type { RefObject } from 'react'
import { SearchInput, searchHint } from './SearchInput'
import { SearchMenu } from './SearchMenu'
import type { SearchMenuState } from './use-search-menu'

type SearchSheetProps = {
  ref: RefObject<HTMLDialogElement | null>
  search: SearchMenuState
  players: SummaryPlayer[]
  // how many openings are found with what is picked
  count: number
}

// the search under a finger. it reaches up to the replay's controls, over the field that opened it
export function SearchSheet({ ref, search, players, count }: SearchSheetProps) {
  return (
    <dialog
      ref={ref}
      aria-label="Search openings"
      onClose={search.close}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto my-0 h-[max(60dvh,calc(100dvh-56.25vw-7.5rem))] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-xl border-t border-line bg-ink text-text backdrop:bg-black/60"
    >
      <div tabIndex={-1} className="min-h-full pb-[env(safe-area-inset-bottom)] outline-none">
        <div className="sticky top-0 z-1 flex items-center gap-1 bg-ink p-3 pr-1 pb-1">
          <div className="relative flex min-h-11 min-w-0 flex-1 items-center rounded-control border border-line pr-2 pl-9">
            <Search className="pointer-events-none absolute left-2.5 size-4 text-soft" aria-hidden />
            <SearchInput search={search} placeholder={searchHint} />
          </div>
          <button
            type="button"
            onClick={search.close}
            className="h-11 shrink-0 cursor-pointer px-3 text-sm font-semibold text-strong tabular-nums"
          >
            Show {count}
          </button>
        </div>
        <SearchMenu search={search} players={players} />
      </div>
    </dialog>
  )
}
