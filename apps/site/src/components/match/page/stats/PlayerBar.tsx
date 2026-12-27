import { useEffect, useRef } from 'react'
import type { BarProps } from './bar/BarLead'
import { BarLead } from './bar/BarLead'
import { pageSides } from './page-sides'

type PlayerBarProps = BarProps & {
  // the bar came into view, so the visitor has seen who is picked
  onSeen: () => void
}

// whose numbers the sections under it show. it stays at the top of the window while they pass, so the pick is made
// once and can be changed anywhere. it is one line of one height in every match, as what sticks under it counts on that
export function PlayerBar({ onSeen, ...props }: PlayerBarProps) {
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const bar = barRef.current

    if (!bar) {
      return
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        onSeen()
      }
    })

    observer.observe(bar)

    return () => observer.disconnect()
  }, [onSeen])

  return (
    <div
      ref={barRef}
      data-player-bar
      className={`sticky top-0 z-20 flex h-[3.75rem] items-center border-y border-line/50 bg-ink ${pageSides}`}
    >
      {/* the first picture lines up with the titles below, not its button */}
      <div
        role="group"
        aria-label="Player"
        className="-mx-2 flex min-w-0 flex-1 items-center gap-1 overflow-hidden px-0.5 max-sm:gap-0"
      >
        <BarLead {...props} />
      </div>
    </div>
  )
}
