import type { FocusEvent, KeyboardEvent, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

const besidePanel = 'right-0 xl:right-auto xl:left-full xl:pl-2'

// a panel beside its trigger opens to the right, and below the row around the trigger where the screen has no room there.
// one low on the screen goes up instead
const sides = {
  below: { root: 'relative', panel: 'top-full left-0 pt-1' },
  beside: { root: 'xl:relative', panel: `${besidePanel} top-full pt-1 xl:top-1/2 xl:-translate-y-1/2 xl:pt-0` },
  besideUp: { root: 'xl:relative', panel: `${besidePanel} bottom-full pb-1 xl:bottom-0 xl:pb-0` },
}

export type RevealSide = keyof typeof sides

type HoverRevealProps = {
  label: string
  triggerClassName?: string
  trigger: ReactNode
  side?: RevealSide
  children: ReactNode
}

// touch screens have no hover, so a tap opens the panel and a second tap or a tap elsewhere closes it
export function HoverReveal({ label, triggerClassName = '', trigger, side = 'below', children }: HoverRevealProps) {
  const [isOpen, setIsOpen] = useState(false)
  const rootRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!isOpen) {
      return
    }

    function closeIfOutside(event: PointerEvent) {
      const isInside = event.target instanceof Node && rootRef.current?.contains(event.target)

      if (!isInside) {
        setIsOpen(false)
      }
    }

    document.addEventListener('pointerdown', closeIfOutside)

    return () => document.removeEventListener('pointerdown', closeIfOutside)
  }, [isOpen])

  function closeOnEscape(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape') {
      setIsOpen(false)
      // focus alone keeps the panel open too
      event.currentTarget.blur()
    }
  }

  // only when the focus went somewhere else, a press on the panel itself takes it nowhere
  function closeOnLeave({ relatedTarget }: FocusEvent) {
    if (relatedTarget && !rootRef.current?.contains(relatedTarget)) {
      setIsOpen(false)
    }
  }

  const openStyle = isOpen ? 'visible opacity-100' : 'invisible opacity-0'

  return (
    <span ref={rootRef} data-reveal-trigger className={`group/reveal inline-flex ${sides[side].root}`}>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-label={label}
        onClick={() => setIsOpen(!isOpen)}
        onKeyDown={closeOnEscape}
        onBlur={closeOnLeave}
        className={`inline-flex min-h-6 cursor-default items-center gap-1.5 ${triggerClassName}`}
      >
        {trigger}
      </button>
      {/* padding instead of a margin, so the pointer can reach the panel without leaving it */}
      <div
        data-reveal
        className={`absolute z-50 ${sides[side].panel} transition-opacity duration-100 group-hover/reveal:visible group-hover/reveal:opacity-100 group-has-[:focus-visible]/reveal:visible group-has-[:focus-visible]/reveal:opacity-100 ${openStyle}`}
      >
        <div className="rounded-control border border-line bg-ink p-1 shadow-xl">{children}</div>
      </div>
    </span>
  )
}
