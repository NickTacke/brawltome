import { momentClock } from '../../match-format'
import { slotColour } from '../../match-styles'
import type { Clip } from '../clips/clip'

type MatchLineProps = {
  // every time it happened, of which one is on the screen
  clips: Clip[]
  on: Clip
  durationMs: number
  className?: string
}

// the whole match as a line under the screen, with a tick for every time it happened and the one on the screen lit:
// which of them it is and when it was, without a word
export function MatchLine({ clips, on, durationMs, className = '' }: MatchLineProps) {
  return (
    <span className={`flex h-7 items-center gap-3 ${className}`}>
      <span className="relative h-full min-w-0 flex-1">
        <span className="absolute inset-x-0 top-1/2 h-px bg-white/15" />
        {clips.map((clip) => {
          const isOn = clip.key === on.key

          return (
            <span
              key={clip.key}
              className={`absolute top-1/2 w-[3px] -translate-1/2 ${isOn ? 'h-4' : 'h-2 opacity-45'}`}
              style={{
                left: `${(clip.startMs / Math.max(durationMs, 1)) * 100}%`,
                background: isOn ? 'var(--color-strong)' : slotColour(clip.attacker ?? 0),
              }}
            />
          )
        })}
      </span>
      <span className="w-9 text-right text-sm text-soft tabular-nums">{momentClock(on.startMs)}</span>
    </span>
  )
}
