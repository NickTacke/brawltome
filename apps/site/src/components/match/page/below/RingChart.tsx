import { useId } from 'react'
import { slotColour } from '../../match-styles'
import type { DodgeGroup, PartCount } from './dodge-parts'
import { countPart, isInGroup } from './dodge-parts'
import type { DodgeWay } from './dodge-ways'
import type { Dodge } from './dodges'
import type { RingFrame, RingLayout, RingWay } from './ring-geometry'
import { layoutOf, ringFromOf, ringWays, spotRing, wayPoint, wedgeShape, wedgeSides } from './ring-geometry'
import { fineColour } from './ways-props'

type RingChartProps = {
  ring: RingRead
  // whose dodges they are
  slot: number
  // the way or the side that is looked at, which the others step back for
  lit: DodgeGroup | null
  // the way the keyboard is on
  focused: DodgeWay | null
}

// what a dodge cost is one colour in every match, the one the figures at the ring have for it
const punished = 'var(--color-strong)'
// the player's colour stays as a frame round a whole way, so one that was punished every time is still theirs
const edge = 3
// the figure of up and of down stands this far past the end of its piece
const figurePast = 15

type Piece = { way: RingWay; total: number; cost: number }
type PieceProps = { piece: Piece; frame: RingFrame; layout: RingLayout; colour: string }

function costOf({ punished: hit, lost }: PartCount): number {
  return hit + lost
}

// the ring of some dodges, read once for its drawing and the places to point at
export type RingRead = { frame: RingFrame; spot: PartCount; pieces: Piece[]; layout: RingLayout }

export function readRing(frame: RingFrame, dodges: Dodge[]): RingRead {
  const spot = countPart('spot', dodges)

  const pieces = ringWays
    .map((way) => {
      const own = countPart(way, dodges)

      return { way, total: own.dodges.length, cost: costOf(own) }
    })
    .filter(({ total }) => total > 0)

  return { frame, spot, pieces, layout: layoutOf(frame, pieces, spot.dodges.length > 0) }
}

// a way: a piece of a ring as large as its count. what it cost is its root, solid and as large as that count, and
// the player's colour goes on along its sides and its end
function Wedge({ piece: { way, total, cost }, frame, layout, colour }: PieceProps) {
  const { inner, reachOf } = layout
  const clipId = useId()
  const whole = wedgeShape(frame, way, inner, reachOf(way, total))

  if (cost === 0) {
    return <path d={whole} fill={colour} />
  }

  return (
    <>
      <clipPath id={clipId}>
        <path d={whole} />
      </clipPath>
      <path d={whole} fill={colour} />
      <path d={wedgeShape(frame, way, inner, reachOf(way, cost))} fill={punished} />
      <path
        d={wedgeSides(frame, way, inner, reachOf(way, total))}
        fill="none"
        stroke={colour}
        strokeWidth={edge * 2}
        clipPath={`url(#${clipId})`}
      />
    </>
  )
}

// up and down belong to neither side, so each has a figure of its own at its piece: how many of its dodges were
// punished, white when some were and the player's colour, quieter, when none were, as the sides have it
function WayFigure({ piece, frame, layout, slot }: Omit<PieceProps, 'colour'> & { slot: number }) {
  const { way, total, cost } = piece
  const at = wayPoint(frame, way, layout.reachOf(way, total) + figurePast)

  return (
    <text
      x={at.x}
      y={at.y}
      textAnchor="middle"
      dominantBaseline="central"
      fill={cost > 0 ? punished : fineColour(slot)}
      className="numeric text-[19px] font-bold"
    >
      {cost} of {total}
    </text>
  )
}

function hasOwnFigure(way: RingWay): boolean {
  return way === 'up' || way === 'down'
}

function ringOf({ middle }: RingFrame, from: number, to: number, colour: string) {
  return <circle cx={middle.x} cy={middle.y} r={(from + to) / 2} fill="none" stroke={colour} strokeWidth={to - from} />
}

// the dodges on the spot: a ring round the middle, always as thick. what they cost is their share of the way round
// it, from the top, white inside the player's colour as in a way. their figure stands in the middle
function SpotRing({ frame, spot, colour }: { frame: RingFrame; spot: PartCount; colour: string }) {
  const total = spot.dodges.length
  const from = ringFromOf(frame)

  if (total === 0) {
    return null
  }

  const radius = from + spotRing / 2
  const around = 2 * Math.PI * radius
  const { x, y } = frame.middle

  return (
    <>
      {ringOf(frame, from, from + spotRing, colour)}
      {costOf(spot) > 0 ? (
        <circle
          cx={x}
          cy={y}
          r={radius}
          fill="none"
          stroke={punished}
          strokeWidth={spotRing - edge * 2}
          strokeDasharray={`${(costOf(spot) / total) * around} ${around}`}
          transform={`rotate(-90 ${x} ${y})`}
        />
      ) : null}
    </>
  )
}

// the mark of the keyboard: a line in the section's light colour round the piece it is on
function FocusMark({ way, ring: { frame, layout, pieces } }: { way: DodgeWay; ring: RingRead }) {
  const look = { fill: 'none', stroke: punished, strokeWidth: 2.5 }

  if (way === 'spot') {
    return <circle cx={frame.middle.x} cy={frame.middle.y} r={ringFromOf(frame) + spotRing + 3} {...look} />
  }

  const piece = pieces.find((own) => own.way === way)

  if (!piece) {
    return null
  }

  return <path d={wedgeShape(frame, way, layout.inner - 3, layout.reachOf(way, piece.total) + 3)} {...look} />
}

const steppedBack = 0.35

function opacityOf(way: DodgeWay, lit: DodgeGroup | null): number {
  return lit !== null && !isInGroup(lit, way) ? steppedBack : 1
}

// where the dodges went: towards the enemy on the right, away from them on the left, up and down between, round the
// ones on the spot. the panel puts the player and the figure of those over the middle
export function RingChart({ ring, slot, lit, focused }: RingChartProps) {
  const { frame, spot, pieces, layout } = ring
  const viewBox = `0 0 ${frame.size.width} ${frame.size.height}`
  const colour = slotColour(slot)

  return (
    <svg viewBox={viewBox} aria-hidden="true" className="block size-full overflow-visible">
      {pieces.map((piece) => (
        <g key={piece.way} opacity={opacityOf(piece.way, lit)}>
          <Wedge piece={piece} frame={frame} layout={layout} colour={colour} />
          {hasOwnFigure(piece.way) ? <WayFigure piece={piece} frame={frame} layout={layout} slot={slot} /> : null}
        </g>
      ))}
      <g opacity={opacityOf('spot', lit)}>
        <SpotRing frame={frame} spot={spot} colour={colour} />
      </g>
      {focused ? <FocusMark way={focused} ring={ring} /> : null}
    </svg>
  )
}
