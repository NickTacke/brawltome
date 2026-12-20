import type { Stage, StageTrail } from '@brawltome/contracts'
import { useId } from 'react'
import { slotColour } from '../match-styles'
import type { PlacedArt } from './map-art'
import { StageGround, stageWidth } from './StageGround'

export type TimeWindow = { fromMs: number; toMs: number }

// a soft dot per position sample, piling up where a player stayed
const dotRadius = 3
const dotOpacity = 0.07
// a fainter white pass only adds up where a player really lived, so the busiest spots turn light in any colour
const coreRadius = 1.5
const coreOpacity = 0.025
const blurRadius = 1.8
// lifts the faint end so most of the map stays visible beside the busiest spot, and stops short of solid so the art
// shows through
const densityCurve = { exponent: 0.6, amplitude: 0.85 }
// so marks and density read the same on a bright sunset as on a night sky
const backgroundTone = 'saturate(0.25) brightness(0.45)'
const onePlayerColour = 'var(--color-primary)'

type StagePictureProps = {
  stage: Stage
  art: PlacedArt[]
  // empty when another layer is shown
  trails: StageTrail[]
  shownSlots: number[]
  window: TimeWindow | null
}

// as the game draws it: covers the frame from its top left with 2 px to spare and never moves with the camera
export function StageBackdrop({ imageUrl }: { imageUrl: string }) {
  return (
    <img
      src={imageUrl}
      alt=""
      className="pointer-events-none absolute -top-px -left-px h-[calc(100%+4px)] w-[calc(100%+4px)] max-w-none object-cover object-left-top"
      style={{ filter: backgroundTone }}
    />
  )
}

function isWithin(timeMs: number, window: TimeWindow | null): boolean {
  return window === null || (timeMs >= window.fromMs && timeMs <= window.toMs)
}

type TrailProps = { trail: StageTrail; colour: string; height: number; window: TimeWindow | null; blurId: string }

function Trail({ trail, colour, height, window, blurId }: TrailProps) {
  const spots = trail.spots.filter(([timeMs]) => isWithin(timeMs, window))

  return (
    <g filter={`url(#${blurId})`}>
      <g fill={colour}>
        {spots.map(([timeMs, x, y]) => (
          <circle key={timeMs} cx={x * stageWidth} cy={y * height} r={dotRadius} opacity={dotOpacity} />
        ))}
      </g>
      <g fill="white">
        {spots.map(([timeMs, x, y]) => (
          <circle key={timeMs} cx={x * stageWidth} cy={y * height} r={coreRadius} opacity={coreOpacity} />
        ))}
      </g>
    </g>
  )
}

export function StagePicture({ stage, art, trails, shownSlots, window }: StagePictureProps) {
  const blurId = useId()
  const height = stageWidth / stage.aspect
  const colourOf = (slot: number) => (shownSlots.length > 1 ? slotColour(slot) : onePlayerColour)

  // overflow-visible: the art runs past the stage box as in the game's view, and the frame cuts it
  return (
    <svg
      viewBox={`0 0 ${stageWidth} ${height}`}
      className="block w-full overflow-visible"
      role="img"
      aria-label="The match on its stage"
    >
      <defs>
        <filter id={blurId} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation={blurRadius} />
          <feComponentTransfer>
            <feFuncA type="gamma" exponent={densityCurve.exponent} amplitude={densityCurve.amplitude} />
          </feComponentTransfer>
        </filter>
      </defs>
      <StageGround stage={stage} art={art} height={height} />
      {trails.map((trail) => (
        <Trail
          key={trail.slot}
          trail={trail}
          colour={colourOf(trail.slot)}
          height={height}
          window={window}
          blurId={blurId}
        />
      ))}
    </svg>
  )
}
