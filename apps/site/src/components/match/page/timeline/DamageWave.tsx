import type { CSSProperties } from 'react'
import { memo, useMemo } from 'react'
import { LegendMark } from '../../LegendMark'
import { slotColour } from '../../match-styles'
import type { MatchStory } from '../match-story'
import type { WaveBar, WaveKo } from './damage-wave'
import { waveBarsOf, waveKosOf } from './damage-wave'

// what is still to come is dim, and lit up to the playhead from the timeline's own --played
const playedOnly: CSSProperties = { clipPath: 'inset(0 calc((1 - var(--played, 0)) * 100%) 0 0)' }

function Bar({ bar }: { bar: WaveBar }) {
  const place: CSSProperties = {
    left: `${bar.from * 100}%`,
    width: `max(${bar.length * 100}%, 5px)`,
    height: `${bar.height * 50}%`,
    background: slotColour(bar.attacker),
  }

  return (
    <span className={`absolute ${bar.isUp ? 'bottom-1/2 rounded-t-[2px]' : 'top-1/2 rounded-b-[2px]'}`} style={place} />
  )
}

function Bars({ bars, className, style }: { bars: WaveBar[]; className?: string; style?: CSSProperties }) {
  return (
    <span className={`absolute inset-0 ${className ?? ''}`} style={style}>
      {bars.map((bar) => (
        <Bar key={bar.key} bar={bar} />
      ))}
    </span>
  )
}

// who went out, on a line down to when
function KoFace({ mark }: { mark: WaveKo }) {
  return (
    <span
      className={`absolute flex w-0 flex-col items-center ${mark.isUp ? 'top-0 bottom-1/2' : 'top-1/2 bottom-0 flex-col-reverse'}`}
      style={{ left: `${mark.at * 100}%` }}
    >
      <LegendMark
        player={mark.victim}
        slot={mark.victim.slot}
        className="size-6 max-w-none rounded max-lg:size-5"
        isDecorative
      />
      <span className="w-0.5 flex-1" style={{ background: slotColour(mark.victim.slot) }} />
    </span>
  )
}

// the replay moves the playhead only, so this is drawn once
export const DamageWave = memo(function DamageWave({ story }: { story: MatchStory }) {
  const bars = useMemo(() => waveBarsOf(story), [story])
  const kos = useMemo(() => waveKosOf(story), [story])

  return (
    <span className="absolute inset-0" aria-hidden="true">
      <span className="absolute inset-x-0 inset-y-3">
        <Bars bars={bars} className="opacity-55" />
        <Bars bars={bars} style={playedOnly} />
        <span className="absolute inset-x-0 top-1/2 h-px bg-ink" />
      </span>
      {kos.map((mark) => (
        <KoFace key={mark.key} mark={mark} />
      ))}
    </span>
  )
})
