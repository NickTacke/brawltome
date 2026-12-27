import type { ReactNode } from 'react'
import type { Rest } from '../moments/rest'
import type { StepRun } from './step-run'

export const restLabels: Record<NonNullable<Rest>, string> = { string: 'Play string', ko: 'Play KO' }

type KeyProps = {
  // null for a word no key does
  keyName: string | null
  // the one to press now
  isLit?: boolean
  isOn?: boolean
  // the main one gets more room to hit
  isWide?: boolean
  // room for the longest word it can say, so the ones after it stay where they are
  room?: string
  onPress: () => void
  children: ReactNode
}

const dark = 'cursor-pointer bg-ink text-text hover:bg-raised hover:text-strong'

const lit =
  'cursor-pointer bg-[color-mix(in_oklab,var(--color-ink),white_28%)] text-white hover:bg-[color-mix(in_oklab,var(--color-ink),white_36%)]'

const off = 'bg-ink text-soft/45'

function lookOf(isLit: boolean, isOn: boolean): string {
  if (!isOn) {
    return off
  }

  return isLit ? lit : dark
}

// a word to press, with the key that does the same. not disabled where it has nowhere to go, so it keeps the focus
export function Key({ keyName, isLit = false, isOn = true, isWide = false, room = '', onPress, children }: KeyProps) {
  return (
    <button
      type="button"
      aria-disabled={!isOn}
      aria-keyshortcuts={keyName === 'Esc' ? 'Escape' : (keyName ?? undefined)}
      onClick={isOn ? onPress : undefined}
      className={`flex h-full items-center justify-center gap-[0.55em] leading-none font-bold whitespace-nowrap transition-colors duration-100 -outline-offset-2 ${isWide ? 'px-[1.6em]' : 'px-[1em]'} ${room} ${lookOf(isLit, isOn)}`}
    >
      {children}
      {keyName ? (
        <kbd
          className={`font-sans text-[0.8em] font-bold pointer-coarse:hidden ${isLit && isOn ? 'opacity-65' : 'opacity-40'}`}
        >
          {keyName}
        </kbd>
      ) : null}
    </button>
  )
}

type StepKeysProps = Pick<StepRun, 'onward' | 'again' | 'previous' | 'leave'> & {
  // the replay stands still, so going on is what is left to do
  isHalted: boolean
  rest: Rest
  // there the browser has Escape for itself
  isFullscreen: boolean
  onPlay: () => void
}

// a row of keys joined into one. on a whole screen the words are larger and need a higher one
export const keyRow =
  'flex h-8 items-stretch gap-[0.15em] overflow-hidden rounded-[0.45em] pointer-fine:in-[:fullscreen]:h-[max(2rem,2.2em)] pointer-coarse:h-11'

// what can be done from the moment the replay is on: one joined row, back on the left and on on the right. each keeps its
// place from one moment to the next. while the replay stands on a hit with more to come, playing that comes first
export function StepKeys({ onward, again, previous, leave, isHalted, rest, isFullscreen, onPlay }: StepKeysProps) {
  const hasRest = isHalted && rest !== null

  return (
    <span className="pointer-events-auto flex flex-wrap gap-[0.6em] text-[max(0.875rem,0.33em)]">
      <span className={keyRow}>
        {previous ? (
          <Key keyName="P" isOn={previous.isOn} onPress={previous.go}>
            Previous
          </Key>
        ) : null}
        <Key keyName={hasRest ? 'Space' : 'R'} isLit={hasRest} room="min-w-[10.5em]" onPress={hasRest ? onPlay : again}>
          {hasRest ? restLabels[rest] : 'Again'}
        </Key>
        <Key keyName={onward.keyName} isLit={isHalted && !hasRest} isWide onPress={onward.go}>
          {onward.label}
        </Key>
      </span>
      {leave ? (
        <span className={keyRow}>
          <Key keyName={isFullscreen ? null : 'Esc'} onPress={leave.go}>
            {leave.label}
          </Key>
        </span>
      ) : null}
    </span>
  )
}
