import type { KeyboardEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { u } from './card-parts'
import type { Spot } from './spots'
import { spotLabel, spotRows, spots } from './spots'

type SpotPickerProps = { spot: Spot; onSpot: (spot: Spot) => void }

// the first spot of the screen's middle and bottom thirds, which the menu rules off
const rowStarts = new Set<Spot>(spotRows.slice(1).map(([first]) => first.key))

function useCloseOutside(isOpen: boolean, close: () => void) {
  const rootRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!isOpen) {
      return
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        close()
      }
    }

    document.addEventListener('pointerdown', onPointerDown)

    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [isOpen, close])

  return rootRef
}

const steps: Partial<Record<string, (index: number) => number>> = {
  ArrowDown: (index) => Math.min(index + 1, spots.length - 1),
  ArrowUp: (index) => Math.max(index - 1, 0),
  Home: () => 0,
  End: () => spots.length - 1,
}

type MenuProps = SpotPickerProps & { onClose: () => void }

// opens upward as in the app, where the settings are at the window's foot. the focus is on a spot from the start
function SpotMenu({ spot, onSpot, onClose }: MenuProps) {
  const pickedRef = useRef<HTMLButtonElement>(null)

  useEffect(() => pickedRef.current?.focus({ preventScroll: true }), [])

  function onKeyDown(event: KeyboardEvent<HTMLSpanElement>) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      onClose()
    }

    const options = [...event.currentTarget.querySelectorAll('button')]
    const next = steps[event.key]?.(options.findIndex((option) => option.matches(':focus')))

    if (next !== undefined) {
      event.preventDefault()
      options[next]?.focus({ preventScroll: true })
    }
  }

  return (
    <span
      role="listbox"
      tabIndex={-1}
      aria-label="Overlay spot"
      onKeyDown={onKeyDown}
      className="absolute right-0 z-3 flex flex-col border-line bg-raised"
      style={{ bottom: `calc(100% + ${u(4)})`, width: u(170), padding: u(4), borderWidth: u(1), borderRadius: u(8) }}
    >
      {spots.map(({ key, label }) => (
        <button
          key={key}
          ref={key === spot ? pickedRef : null}
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={key === spot}
          onClick={() => {
            onSpot(key)
            onClose()
          }}
          className={`cursor-pointer text-left font-normal hover:bg-line/70 hover:text-strong aria-selected:bg-primary/18 aria-selected:text-strong ${rowStarts.has(key) ? 'border-t border-line' : ''}`}
          style={{ padding: `${u(6)} ${u(10)}`, borderRadius: u(5), marginTop: rowStarts.has(key) ? u(4) : undefined }}
        >
          {label}
        </button>
      ))}
    </span>
  )
}

// the app's own menu for where its cards go, and it moves the cards on this page too
export function SpotPicker({ spot, onSpot }: SpotPickerProps) {
  const [isOpen, setIsOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const rootRef = useCloseOutside(isOpen, () => setIsOpen(false))

  // the keyboard goes on from the button
  function close() {
    setIsOpen(false)
    buttonRef.current?.focus({ preventScroll: true })
  }

  return (
    <span ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Overlay spot: ${spotLabel(spot)}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={isOpen ? close : () => setIsOpen(true)}
        className="flex cursor-pointer items-center border-line bg-raised/60 font-normal text-strong hover:border-primary/80 aria-expanded:border-primary/80"
        style={{ gap: u(8), padding: `${u(7)} ${u(10)} ${u(7)} ${u(12)}`, borderWidth: u(1), borderRadius: u(7) }}
      >
        {spotLabel(spot)}
        <svg
          viewBox="0 0 10 10"
          aria-hidden="true"
          className="fill-none stroke-soft"
          style={{ width: u(10), strokeWidth: 1.4 }}
        >
          <path d="M2 3.5l3 3 3-3" />
        </svg>
      </button>
      {isOpen ? <SpotMenu spot={spot} onSpot={onSpot} onClose={close} /> : null}
    </span>
  )
}
