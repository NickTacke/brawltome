import type { CSSProperties, ReactNode } from 'react'
import { memo } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage } from '../../match-format'
import { damageColour } from '../../match-styles'
import type { DamageLane, DamageStep, Life } from './damage-lanes'
import { heightOf } from './damage-lanes'

const percent = (share: number) => `${(share * 100).toFixed(3)}%`

// the climb in the colours the game gives a player at that damage, cut to its own height at every hit
function climbLook(steps: DamageStep[]): CSSProperties {
  const colours = steps.map(({ from, to, damage }) => `${damageColour(damage)} ${percent(from)} ${percent(to)}`)

  const edge = steps.flatMap(({ from, to, damage }) => {
    const top = percent(1 - heightOf(damage))

    return [`${percent(from)} ${top}`, `${percent(to)} ${top}`]
  })

  return {
    background: `linear-gradient(90deg, ${colours.join(', ')})`,
    clipPath: `polygon(0% 100%, ${edge.join(', ')}, 100% 100%)`,
  }
}

function LifeClimb({ life }: { life: Life }) {
  return (
    <span className="absolute inset-y-0" style={{ left: percent(life.from), width: percent(life.to - life.from) }}>
      <span className="absolute inset-0" style={climbLook(life.steps)} />
      {life.ko ? (
        <span className="absolute right-1.5 bottom-0.5 text-[0.8125rem] leading-none font-bold text-white tabular-nums [text-shadow:0_1px_2px_rgb(0_0_0/0.55)] max-lg:hidden">
          {formatDamage(life.ko.damage)}
        </span>
      ) : null}
    </span>
  )
}

// however many there are, the lanes stay on the first screen with the replay, and a face no taller than its lane
function laneHeight(laneCount: number): string {
  if (laneCount > 4) {
    return 'h-4 [--lane-face:1rem]'
  }

  return laneCount > 2 ? 'h-5 max-lg:h-4' : 'h-8 max-lg:h-6'
}

// the lanes one under another, a little apart between the teams. what stands in one is up to the caller, so that more
// than one layer can lie over the same lanes
export function LaneStack({ sides, children }: { sides: DamageLane[][]; children: (lane: DamageLane) => ReactNode }) {
  const height = laneHeight(sides.flat().length)

  return (
    <span className="grid gap-2.5">
      {sides.map((lanes) => (
        <span key={lanes[0]?.player.slot} className="grid gap-1">
          {lanes.map((lane) => (
            <span key={lane.player.slot} className={`relative block ${height}`}>
              {children(lane)}
            </span>
          ))}
        </span>
      ))}
    </span>
  )
}

// the replay moves the playhead only, so this is drawn once
export const DamageLanes = memo(function DamageLanes({ sides }: { sides: DamageLane[][] }) {
  return (
    <span className="block" aria-hidden="true">
      <LaneStack sides={sides}>
        {({ player, lives }) => (
          <>
            <LegendMark
              player={player}
              slot={player.slot}
              className="absolute top-1/2 right-full mr-2.5 size-(--lane-face,1.25rem) -translate-y-1/2 rounded max-lg:size-4"
              isDecorative
            />
            {lives.map((life) => (
              <LifeClimb key={life.key} life={life} />
            ))}
          </>
        )}
      </LaneStack>
    </span>
  )
})
