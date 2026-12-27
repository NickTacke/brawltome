import type { Ref } from 'react'
import { LegendMark } from '../../../LegendMark'
import type { MatchPlayer } from '../../../match-players'

type Look = { mark: string; name: string }

const pickedLook: Look = {
  mark: 'size-9',
  name: 'text-xl font-bold tracking-tight text-strong',
}

const otherLook: Look = {
  mark: 'size-7 opacity-80 group-hover:opacity-100',
  name: 'max-w-56 text-[0.95rem] font-semibold text-soft group-hover:text-strong',
}

type BarPlayerProps = {
  player: MatchPlayer
  isPicked: boolean
  isOwn: boolean
  // a phone has no room for every name, so there only some show theirs beside the picture
  hasNameOnPhone: boolean
  onPick: (slot: number) => void
  ref?: Ref<HTMLButtonElement>
}

// a player of the bar: their picture in its frame and their name, to press. the visitor's own is told quietly
export function BarPlayer({ player: { slot, player }, isPicked, isOwn, hasNameOnPhone, onPick, ref }: BarPlayerProps) {
  const look = isPicked ? pickedLook : otherLook
  // of two names on a phone the picked one's is cut last. a picture alone keeps its size
  const phoneSize = hasNameOnPhone ? 'max-sm:min-w-24 max-sm:shrink-[1000]' : 'max-sm:shrink-0'
  const otherButton = `cursor-pointer hover:bg-raised/60 ${phoneSize}`

  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={isPicked}
      onClick={() => onPick(slot)}
      className={`group relative flex h-11 min-w-11 items-center gap-2.5 rounded-lg px-2 transition-colors focus-visible:outline-2 focus-visible:outline-strong ${isPicked ? '' : otherButton}`}
    >
      <LegendMark player={player} slot={slot} className={`rounded-md transition-opacity ${look.mark}`} isDecorative />
      <span className={`flex min-w-0 items-baseline gap-1.5 ${hasNameOnPhone ? '' : 'max-sm:sr-only'}`}>
        <span className={`truncate ${look.name}`}>{player.name}</span>
        {/* a phone needs the room for the name */}
        {isOwn ? <span className="text-xs font-semibold text-soft max-sm:hidden">you</span> : null}
      </span>
    </button>
  )
}
