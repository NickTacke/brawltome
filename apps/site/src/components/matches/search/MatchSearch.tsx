import { X } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import { useRef, useState } from 'react'
import { SearchField } from '../../search/SearchField'
import { useSlashFocus } from '../../search/use-slash-focus'
import { useSlowNavigation } from '../../use-slow-navigation'
import { useAddressText } from './use-address-text'
import { useTypedText } from './use-typed-text'

type MatchSearchProps = {
  // the text the list on the page was searched for
  shown: string | undefined
}

// the leaderboard's field, which narrows the list under it instead of opening a panel
export function MatchSearch({ shown }: MatchSearchProps) {
  const { text, search } = useAddressText(shown)
  const { typed, type, clear } = useTypedText(text, search)
  const [isFocused, setIsFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const isSlow = useSlowNavigation()
  const isSearching = isSlow && text !== shown

  useSlashFocus(inputRef)

  function leaveOnEscape(event: KeyboardEvent<HTMLInputElement>) {
    // escape also drops a word that is still being composed, such as a japanese one
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
      clear()
      inputRef.current?.blur()
    }
  }

  function clearByButton() {
    clear()
    inputRef.current?.focus()
  }

  return (
    <div onBlur={() => setIsFocused(false)} className="relative w-full xl:w-80 2xl:w-96">
      <SearchField
        label="Search these matches by player, legend or map"
        placeholder="Player, legend or map"
        heightStyle="h-11"
        inputRef={inputRef}
        query={typed}
        isOpen={isFocused || typed !== ''}
        isSearching={isSearching}
        onQuery={type}
        onFocus={() => setIsFocused(true)}
        onKeyDown={leaveOnEscape}
      />
      {typed === '' || isSearching ? null : (
        <button
          type="button"
          aria-label="Clear search"
          onClick={clearByButton}
          className="absolute inset-y-0 right-1.5 my-auto flex size-8 items-center justify-center rounded-md text-soft transition-colors hover:text-strong"
        >
          <X className="size-4.5" aria-hidden />
        </button>
      )}
    </div>
  )
}
