import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'
import type { BarProps } from './bar/BarLead'
import { BarLead } from './bar/BarLead'
import { pageSides } from './page-sides'

function useSeen(ref: RefObject<HTMLElement | null>, onSeen: () => void): void {
  useEffect(() => {
    const element = ref.current

    if (!element) {
      return
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        onSeen()
      }
    })

    observer.observe(element)

    return () => observer.disconnect()
  }, [ref, onSeen])
}

type PlayerBarProps = BarProps & {
  // the bar came into view, so the visitor has seen who is picked
  onSeen: () => void
}

// whose numbers the sections under it show. it stays at the top of the window while they pass, so the pick is made
// once and can be changed anywhere. it is one line of one height in every match, as what sticks under it counts on that
export function PlayerBar({ onSeen, onPick, ...props }: PlayerBarProps) {
  const barRef = useRef<HTMLDivElement>(null)
  const playersRef = useRef<HTMLDivElement>(null)

  useSeen(barRef, onSeen)

  // the picked player goes to the front, which a pick at the far end of a full bar has scrolled away
  const pickAndShow = (slot: number) => {
    playersRef.current?.scrollTo({ left: 0 })
    onPick(slot)
  }

  return (
    <div
      ref={barRef}
      data-player-bar
      className={`sticky top-0 z-20 flex h-[3.75rem] items-center border-y border-line/50 bg-ink ${pageSides}`}
    >
      {/* the first picture lines up with the titles below, not its button */}
      <div
        ref={playersRef}
        role="group"
        aria-label="Player"
        className="-mx-2 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overflow-y-hidden px-0.5 [scrollbar-width:none] max-sm:gap-0"
      >
        <BarLead {...props} onPick={pickAndShow} />
      </div>
    </div>
  )
}
