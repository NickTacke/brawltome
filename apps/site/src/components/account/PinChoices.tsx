import { keepFieldFocus } from '../search/keep-field-focus'
import { PlayerHit } from '../search/PlayerHit'
import { SearchLoadingRows, SearchMessage } from '../search/SearchPanel'
import { activeResultRowStyle, resultRowStyle } from '../search/search-styles'
import type { SearchAnswer } from '../search/use-search-results'
import type { PinChoice, PinChoiceState } from './pin-choices'

const stateLabels: Record<PinChoiceState, string> = { open: 'Pin', pinned: 'Pinned', own: 'You' }

type ChoiceRowProps = { choice: PinChoice; query: string; isActive: boolean; isBusy: boolean; onPin: () => void }

function ChoiceRow({ choice, query, isActive, isBusy, onPin }: ChoiceRowProps) {
  const { brawlhallaId, hit, state } = choice
  const isOpen = state === 'open'

  return (
    <button
      type="button"
      role="option"
      aria-selected={isActive}
      data-active={isActive}
      disabled={!isOpen || isBusy}
      onMouseDown={keepFieldFocus}
      onClick={onPin}
      className={`w-full text-left ${resultRowStyle} ${isActive ? activeResultRowStyle : ''}`}
    >
      {hit ? (
        <PlayerHit player={hit} query={query} />
      ) : (
        <span className="flex-1 font-semibold text-strong">Player {brawlhallaId}</span>
      )}
      <span className={`w-14 shrink-0 text-right text-sm font-semibold ${isOpen ? 'text-primary' : 'text-soft'}`}>
        {stateLabels[state]}
      </span>
    </button>
  )
}

export type PinChoicesProps = {
  answer: SearchAnswer
  choices: PinChoice[]
  query: string
  activeIndex: number
  isBusy: boolean
  onPin: (choice: PinChoice) => void
}

function ChoicesBody({ answer, choices, query, activeIndex, isBusy, onPin }: PinChoicesProps) {
  if (answer.status === 'failed') {
    return <SearchMessage text="Search failed. Try again in a moment." />
  }

  if (choices.length === 0 && answer.status === 'done') {
    return <SearchMessage text="No results" />
  }

  if (choices.length === 0) {
    return <SearchLoadingRows />
  }

  return choices.map((choice, index) => (
    <ChoiceRow
      key={choice.brawlhallaId}
      choice={choice}
      query={query}
      isActive={index === activeIndex}
      isBusy={isBusy}
      onPin={() => onPin(choice)}
    />
  ))
}

export function PinChoices(props: PinChoicesProps) {
  return (
    <div
      id="pin-choices"
      role="listbox"
      aria-label="Players"
      className="absolute top-full right-0 left-0 z-30 overflow-hidden rounded-b-control border-x border-b border-soft/30 bg-ink shadow-xl"
    >
      <ChoicesBody {...props} />
    </div>
  )
}
