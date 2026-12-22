import type { CSSProperties } from 'react'
import { memo, useMemo } from 'react'
import { LegendMark } from '../../LegendMark'
import { slotColour } from '../../match-styles'
import type { MatchStory } from '../match-story'
import type { WaveColumn, WaveKo } from './damage-wave'
import { waveKosOf, waveOf } from './damage-wave'

// what is still to come is dim, and lit up to the playhead from the timeline's own --played
const playedOnly: CSSProperties = { clipPath: 'inset(0 calc((1 - var(--played, 0)) * 100%) 0 0)' }

// columns of an even width, so the line reads as one shape however the hits fell
const wideCount = 120
const narrowCount = 54

function Column({ column, isUp }: { column: WaveColumn; isUp: boolean }) {
  return (
    <span className={`flex min-w-0 flex-1 ${isUp ? 'flex-col-reverse' : 'flex-col'}`}>
      <span
        className={`flex min-h-[3px] flex-col overflow-hidden ${isUp ? 'rounded-t-[3px]' : 'rounded-b-[3px]'} ${column.parts.length > 0 ? '' : 'bg-white/15'}`}
        style={{ height: `${column.height * 100}%` }}
      >
        {column.parts.map(({ slot, share }) => (
          <span key={slot} style={{ height: `${share * 100}%`, background: slotColour(slot) }} />
        ))}
      </span>
    </span>
  )
}

function Half({ columns, isUp }: { columns: WaveColumn[]; isUp: boolean }) {
  return (
    <span className="flex flex-1 gap-[3px] max-lg:gap-0.5">
      {columns.map((column) => (
        <Column key={column.stretch} column={column} isUp={isUp} />
      ))}
    </span>
  )
}

function Shape({ story, count, className }: { story: MatchStory; count: number; className: string }) {
  const wave = useMemo(() => waveOf(story, count), [story, count])

  const halves = (
    <>
      <Half columns={wave.up} isUp />
      <Half columns={wave.down} isUp={false} />
    </>
  )

  return (
    <span className={`absolute inset-0 ${className}`}>
      <span className="absolute inset-0 flex flex-col gap-0.5 opacity-50">{halves}</span>
      <span className="absolute inset-0 flex flex-col gap-0.5" style={playedOnly}>
        {halves}
      </span>
    </span>
  )
}

// who went out, over the moment they did
function KoFace({ mark }: { mark: WaveKo }) {
  return (
    <span
      className={`absolute flex w-0 flex-col items-center ${mark.isUp ? 'top-0 bottom-1/2' : 'top-1/2 bottom-0 flex-col-reverse'}`}
      style={{ left: `${mark.at * 100}%` }}
    >
      <LegendMark
        player={mark.victim}
        slot={mark.victim.slot}
        className="size-6 max-w-none rounded-md max-lg:size-5 max-lg:rounded"
        isDecorative
      />
      <span className="w-px flex-1 bg-strong" />
    </span>
  )
}

// the replay moves the playhead only, so this is drawn once
export const DamageWave = memo(function DamageWave({ story }: { story: MatchStory }) {
  const kos = useMemo(() => waveKosOf(story), [story])

  return (
    <span className="absolute inset-0" aria-hidden="true">
      <span className="absolute inset-x-0 inset-y-3">
        <Shape story={story} count={wideCount} className="max-lg:hidden" />
        <Shape story={story} count={narrowCount} className="lg:hidden" />
      </span>
      {kos.map((mark) => (
        <KoFace key={mark.key} mark={mark} />
      ))}
    </span>
  )
})
