import type { SummaryPlayer } from '@brawltome/contracts'
import type { Timeline } from '@brawltome/replay-core'
import { playerStateAt } from '@brawltome/replay-core'
import { use, useEffect, useRef } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour } from '../../match-styles'
import { stepOfTime } from '../../viewer/use-viewer-review'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { fitToBox, REDRAW_EVERY_MS, StillsContext } from '../replay/stills'

type HoverPictureProps = { timeMs: number; share: number; story: MatchStory; replay: MatchReplay | null }

// draws the pointed at moment at most once a frame, and again while its art is on the way
function useMomentPicture(step: number | null) {
  const { viewer } = use(StillsContext)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (step === null || !viewer) {
      return
    }

    let timer: ReturnType<typeof setTimeout> | undefined

    const draw = () => {
      const canvas = canvasRef.current

      if (canvas && fitToBox(canvas) && !viewer.drawStill(canvas, { step })) {
        timer = setTimeout(draw, REDRAW_EVERY_MS)
      }
    }

    const frame = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [step, viewer])

  return canvasRef
}

type PlayerDamageProps = { player: SummaryPlayer; timeline: Timeline; step: number }

function PlayerDamage({ player, timeline, step }: PlayerDamageProps) {
  const damage = playerStateAt(timeline, player.slot, step)?.damage ?? 0

  return (
    <span className="flex items-center gap-1.5">
      <LegendMark player={player} slot={player.slot} className="size-4 rounded" isDecorative />
      <span style={{ color: damageTextColour(damage) }}>{formatDamage(damage)}</span>
    </span>
  )
}

// the moment under the pointer, with the damage everyone is at. without a replay that is only its time
export function HoverPicture({ timeMs, share, story, replay }: HoverPictureProps) {
  const step = replay ? stepOfTime(replay.source, timeMs) : null
  const { canDraw } = use(StillsContext)
  const canvasRef = useMomentPicture(step)

  return (
    <div className="absolute inset-y-0" style={{ left: `${share * 100}%` }}>
      <span className="absolute inset-y-0 w-px bg-strong/50" />
      <div
        className={`absolute bottom-full z-20 mb-2 overflow-hidden rounded-md bg-raised shadow-xl ${canDraw ? 'w-72 max-lg:w-52' : ''}`}
        style={{ left: 0, transform: `translateX(-${share * 100}%)` }}
      >
        {canDraw ? <canvas ref={canvasRef} className="block aspect-video w-full bg-ink" aria-hidden="true" /> : null}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-1.5 text-sm font-bold tabular-nums">
          {replay && step !== null
            ? story.players.map((player) => (
                <PlayerDamage key={player.slot} player={player} timeline={replay.timeline} step={step} />
              ))
            : null}
          <span className="ml-auto text-xs font-semibold text-soft">{momentClock(timeMs)}</span>
        </div>
      </div>
    </div>
  )
}
