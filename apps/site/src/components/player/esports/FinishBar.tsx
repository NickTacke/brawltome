import { useRef } from 'react'
import { HoverCard, useHoverCard } from '../HoverCard'
import type { FinishPart } from './finish-parts'
import { PartPreview, partHint } from './PartPreview'

type FinishBarProps = { parts: FinishPart[]; openLabel: string | null; onPick: (label: string) => void }

type PartButtonProps = {
  part: FinishPart
  isOpen: boolean
  isBehind: boolean
  onClick: () => void
  onPoint: (button: HTMLElement) => void
  onLeave: () => void
}

function PartButton({ part, isOpen, isBehind, onClick, onPoint, onLeave }: PartButtonProps) {
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      onClick={onClick}
      onMouseEnter={(event) => onPoint(event.currentTarget)}
      onMouseLeave={onLeave}
      onFocus={(event) => onPoint(event.currentTarget)}
      onBlur={onLeave}
      className={`group min-w-0 cursor-pointer text-left transition-opacity duration-150 ${isBehind ? 'opacity-35 hover:opacity-100' : ''}`}
    >
      <span
        className="block h-7 rounded-[3px] transition-[filter,background-color] duration-150 group-hover:brightness-125"
        style={{ backgroundColor: isOpen ? part.openColour : part.restColour }}
      />
      <span className="numeric mt-2.5 block text-[1.75rem] leading-none font-bold tracking-tight text-strong">
        {part.results.length}
      </span>{' '}
      <span className="numeric mt-1 block text-[0.8125rem] font-semibold whitespace-nowrap text-soft transition-colors group-hover:text-strong max-sm:text-xs">
        {part.label}
      </span>
    </button>
  )
}

// all finishes in one bar, a part as wide as it is often. a rare one keeps room for its words and a finger
export function FinishBar({ parts, openLabel, onPick }: FinishBarProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const { card, show, hide, dismiss } = useHoverCard<FinishPart>(containerRef)
  // on a narrow phone six parts don't all get their room, and share what there is
  const leastWidth = `min(3.25rem, ${100 / parts.length}% - 3px)`
  const columns = parts.map(({ results }) => `minmax(${leastWidth}, ${results.length}fr)`).join(' ')

  function pick(label: string) {
    dismiss()
    onPick(label)
  }

  return (
    <div ref={containerRef} className="relative mt-4 grid gap-[3px]" style={{ gridTemplateColumns: columns }}>
      {parts.map((part) => {
        const isOpen = part.label === openLabel

        return (
          <PartButton
            key={part.label}
            part={part}
            isOpen={isOpen}
            isBehind={openLabel !== null && !isOpen}
            onClick={() => pick(part.label)}
            // the rows of an open part are on screen already
            onPoint={(button) => !isOpen && show(part, button)}
            onLeave={hide}
          />
        )
      })}
      {card && (
        <HoverCard position={card} hint={partHint(card.item)}>
          <PartPreview part={card.item} />
        </HoverCard>
      )}
    </div>
  )
}
