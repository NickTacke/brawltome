import { Search } from 'lucide-react'
import type { KeyboardEvent, RefObject } from 'react'

type SearchFieldProps = {
  label: string
  placeholder: string
  // the id of the panel with the results
  panelId: string
  heightStyle?: string
  inputRef: RefObject<HTMLInputElement | null>
  query: string
  isOpen: boolean
  isPanelShown: boolean
  isSearching: boolean
  onQuery: (query: string) => void
  onFocus: () => void
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
}

const fieldStyle = 'w-full border bg-ink pr-12 pl-11 transition-colors placeholder:text-soft focus-visible:outline-none'

// the panel joins the field under one outline, so the field drops its bottom corners while it is open
const joinedStyle = 'rounded-t-control rounded-b-none border-soft/30'
const aloneStyle = 'rounded-control border-line focus:border-soft/50'

function FieldHint({ isOpen, isSearching }: { isOpen: boolean; isSearching: boolean }) {
  if (isSearching) {
    return (
      <span
        aria-hidden="true"
        className="absolute inset-y-0 right-3 my-auto size-5 animate-spin rounded-full border-2 border-line border-t-soft"
      />
    )
  }

  if (isOpen) {
    return null
  }

  return (
    <kbd className="pointer-events-none absolute inset-y-0 right-3 my-auto hidden size-6 items-center justify-center rounded-md border border-line numeric text-xs text-soft md:flex">
      /
    </kbd>
  )
}

export function SearchField(props: SearchFieldProps) {
  const { label, placeholder, panelId, heightStyle = 'h-12' } = props
  const { inputRef, query, isOpen, isPanelShown, isSearching, onQuery, onFocus, onKeyDown } = props

  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <Search className="pointer-events-none absolute inset-y-0 left-3 my-auto size-5 text-soft" aria-hidden="true" />
      <input
        ref={inputRef}
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-expanded={isPanelShown}
        aria-controls={panelId}
        aria-autocomplete="list"
        autoComplete="off"
        maxLength={100}
        spellCheck={false}
        placeholder={placeholder}
        className={`${heightStyle} ${fieldStyle} ${isPanelShown ? joinedStyle : aloneStyle}`}
      />
      <FieldHint isOpen={isOpen} isSearching={isSearching} />
    </label>
  )
}
