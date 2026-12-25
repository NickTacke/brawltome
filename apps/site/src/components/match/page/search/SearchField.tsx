import type { SummaryPlayer } from '@brawltome/contracts'
import { Search } from 'lucide-react'
import type { FocusEvent, ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import { LegendMark } from '../../LegendMark'
import { weaponImageUrl } from '../../modules/weapon-image'
import { weaponIconName } from '../../weapon-icon'
import { SearchMenu, searchMenuId } from './SearchMenu'
import type { SearchOption } from './search-option'
import { hasToken, withoutGroup } from './search-option'
import type { SearchMenuState } from './use-search-menu'
import { useSearchSheet } from './use-search-sheet'

type TokenProps = { option: SearchOption; players: SummaryPlayer[]; onRemove: () => void }

function Token({ option, players, onRemove }: TokenProps) {
  const player = players.find(({ slot }) => slot === option.slot)

  return (
    <span className="flex h-6 min-w-0 shrink-0 items-center gap-1 rounded bg-white/[0.14] pl-1.5 text-[0.8125rem] leading-none font-semibold text-strong">
      {option.weapon && weaponIconName(option.weapon) ? (
        <img src={weaponImageUrl(option.weapon)} alt="" className="size-4 object-contain" />
      ) : null}
      {player ? <LegendMark player={player} slot={player.slot} className="size-4 rounded-sm" isDecorative /> : null}
      <span className="max-w-28 truncate py-1">{option.label}</span>
      <button
        type="button"
        aria-label={`Remove ${option.label}`}
        onClick={onRemove}
        className="flex h-6 w-5 cursor-pointer items-center justify-center rounded text-soft hover:text-strong pointer-coarse:w-7"
      >
        ×
      </button>
    </span>
  )
}

type SearchFieldProps = {
  search: SearchMenuState
  players: SummaryPlayer[]
  picks: SearchOption[]
  onPicks: (picks: SearchOption[]) => void
  // where the replay is in what is found, as a browser's own search says it
  counter: ReactNode
}

// the site's own search field, with room for what is picked
const fieldLook = 'flex min-h-10 min-w-0 flex-1 items-center gap-2 border bg-ink py-1.5 pr-3 pl-9 transition-colors'

function SearchInput({ search, placeholder }: { search: SearchMenuState; placeholder: string }) {
  return (
    <input
      ref={search.inputRef}
      type="text"
      role="combobox"
      aria-label="Search openings"
      aria-expanded={search.isOpen}
      aria-controls={searchMenuId}
      aria-activedescendant={search.active ? `${searchMenuId}-${search.active.key}` : undefined}
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      placeholder={placeholder}
      title="Search openings (/)"
      value={search.typed}
      onChange={(event) => search.type(event.target.value)}
      onFocus={search.open}
      onClick={search.open}
      onKeyDown={search.onKeyDown}
      className="h-6 min-w-12 flex-1 bg-transparent px-1.5 text-[0.8125rem] text-strong outline-none placeholder:text-soft pointer-coarse:text-base"
    />
  )
}

// the way into the list: pressed, it shows what the match holds, and typing narrows that
export function SearchField({ search, players, picks, onPicks, counter }: SearchFieldProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const { isTouch, sheetRef } = useSearchSheet(search)
  const tokens = picks.filter(hasToken)
  const placeholder = tokens.length > 0 ? '' : 'Move, weapon or KO'
  const activeKey = search.active?.key
  const isPanelOpen = !isTouch && search.isOpen

  // keeps the option the keys are on in sight
  useEffect(() => {
    if (activeKey !== undefined) {
      rootRef.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' })
    }
  }, [activeKey])

  const closeWhenFocusLeaves = (event: FocusEvent) => {
    if (!isTouch && !rootRef.current?.contains(event.relatedTarget)) {
      search.close()
    }
  }

  const removed = (option: SearchOption) => () => onPicks(withoutGroup(picks, option.group))

  return (
    <div ref={rootRef} onBlur={closeWhenFocusLeaves} className="relative flex min-w-0 flex-1">
      <div
        className={`${fieldLook} ${isPanelOpen ? 'rounded-t-control border-soft/30' : 'rounded-control border-line focus-within:border-soft/50'}`}
      >
        <Search className="pointer-events-none absolute top-3 left-2.5 size-4 text-soft" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          {tokens.map((option) => (
            <Token key={option.key} option={option} players={players} onRemove={removed(option)} />
          ))}
          {isTouch ? (
            <button
              type="button"
              onClick={search.open}
              className="h-6 min-w-12 flex-1 cursor-pointer px-1.5 text-left text-[0.8125rem] text-soft"
            >
              {placeholder || <span className="sr-only">Search openings</span>}
            </button>
          ) : (
            <SearchInput search={search} placeholder={placeholder} />
          )}
        </div>
        {counter}
      </div>
      {isTouch ? (
        <dialog
          ref={sheetRef}
          aria-label="Search openings"
          onClose={search.close}
          className="fixed inset-x-0 top-auto bottom-0 mx-auto my-0 h-[max(60dvh,calc(100dvh-56.25vw-7.5rem))] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-xl border-t border-line bg-ink pb-[env(safe-area-inset-bottom)] text-text backdrop:bg-black/60"
        >
          <div className="sticky top-0 z-1 bg-ink p-3 pb-1">
            <div className="relative flex min-h-11 items-center rounded-control border border-line pr-2 pl-9">
              <Search className="pointer-events-none absolute left-2.5 size-4 text-soft" aria-hidden />
              <SearchInput search={search} placeholder="Move, weapon or KO" />
            </div>
          </div>
          <SearchMenu search={search} players={players} />
        </dialog>
      ) : null}
      {isPanelOpen ? (
        <div className="absolute inset-x-0 top-full z-20 max-h-[min(34rem,70vh)] overflow-y-auto overscroll-contain rounded-b-control border-x border-b border-soft/30 bg-ink shadow-xl [scrollbar-width:thin]">
          <SearchMenu search={search} players={players} />
        </div>
      ) : null}
    </div>
  )
}
