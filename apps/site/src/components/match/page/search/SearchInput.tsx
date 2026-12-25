import { searchMenuId } from './SearchMenu'
import type { SearchMenuState } from './use-search-menu'

export const searchHint = 'Move, weapon or KO'

export function SearchInput({ search, placeholder }: { search: SearchMenuState; placeholder: string }) {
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
