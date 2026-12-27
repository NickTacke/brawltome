import type { Ref } from 'react'
import { LegendMark } from '../../../LegendMark'
import type { MatchPlayer } from '../../../match-players'

type Look = { button: string; mark: string; name: string }

const pickedLook: Look = {
  button: 'shrink',
  mark: 'size-9',
  name: 'text-xl font-bold tracking-tight text-strong',
}

const otherLook: Look = {
  button: 'shrink-0 cursor-pointer hover:bg-raised/60 sm:shrink',
  mark: 'size-7 opacity-80 group-hover:opacity-100',
  name: 'max-w-56 text-[0.95rem] font-semibold text-soft group-hover:text-strong',
}

type BarPlayerProps = {
  player: MatchPlayer
  isPicked: boolean
  isOwn: boolean
  // a phone has no room for every name, so there only some have theirs beside the picture
  hasNameOnPhone: boolean
  onPick: (slot: number) => void
  ref?: Ref<HTMLButtonElement>
}

// a player of the bar: their picture in its frame and their name, to press. the visitor's own is told quietly
export function BarPlayer({ player: { slot, player }, isPicked, isOwn, hasNameOnPhone, onPick, ref }: BarPlayerProps) {
  const look = isPicked ? pickedLook : otherLook

  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={isPicked}
      onClick={() => onPick(slot)}
      className={`group flex h-11 min-w-11 items-center gap-2.5 rounded-lg px-2 transition-colors focus-visible:outline-2 focus-visible:outline-strong ${look.button}`}
    >
      <LegendMark
        player={player}
        slot={slot}
        className={`rounded-md transition-opacity ${look.mark}`}
        isDecorative={hasNameOnPhone}
      />
      <span className={`min-w-0 items-baseline gap-1.5 ${hasNameOnPhone ? 'flex' : 'hidden sm:flex'}`}>
        <span className={`truncate ${look.name}`}>{player.name}</span>
        {/* a phone needs the room for the name */}
        {isOwn ? <span className="text-xs font-semibold text-soft max-sm:hidden">you</span> : null}
      </span>
    </button>
  )
}
