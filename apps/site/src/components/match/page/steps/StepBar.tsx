import type { SummaryPlayer } from '@brawltome/contracts'
import type { ReactNode } from 'react'
import { useRef } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import { useFocusRelease } from '../moments/use-focus-release'
import type { PanelStep } from '../review/ReviewPanel'
import { CallLine } from './CallLine'
import { restLabels } from './StepKeys'
import type { StepRun } from './step-run'
import { useRest } from './use-landed'

// beside the site's rail, where that stands. a phone held sideways has no room for it, and says it on the picture
const bar =
  'bg-raised px-3 lg:hidden max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 md:max-lg:left-[3.5625rem] sideways:hidden'

const part = 'flex h-12 cursor-pointer items-center justify-center text-base font-bold whitespace-nowrap'
const dark = 'bg-white/[0.06] text-text active:bg-white/[0.12]'
const lit = 'bg-white/[0.2] text-white active:bg-white/[0.28]'
const off = 'bg-white/[0.06] text-soft/50'

type PartProps = { look: string; isOn?: boolean; onPress: () => void; children: ReactNode }

function Part({ look, isOn = true, onPress, children }: PartProps) {
  return (
    <button
      type="button"
      aria-disabled={!isOn}
      onClick={isOn ? onPress : undefined}
      className={`${part} ${isOn ? look : off}`}
    >
      {children}
    </button>
  )
}

type RunProps = {
  run: StepRun
  players: SummaryPlayer[]
  time: TimeStore
  isOnTheWay: boolean
  isHalted: boolean
  onPlay: () => void
}

type StepBarProps = Omit<RunProps, 'run'> & {
  // null while no moment is watched
  run: StepRun | null
  // the review, where it can be started or gone on with from here
  start: { said: string; advance: PanelStep } | null
}

function RunParts({ run, players, time, isOnTheWay, isHalted, onPlay }: RunProps) {
  const { title, place, onward, again, previous, leave } = run
  const rest = useRest(time, run.called)
  const hasRest = isHalted && !isOnTheWay && rest !== null

  return (
    <>
      <div className="flex h-9 items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[0.9375rem] font-bold text-strong">
          {title}
          {place ? (
            <span className="numeric ml-2 font-semibold text-soft">{`${place.index + 1}/${place.count}`}</span>
          ) : null}
        </p>
        {leave ? (
          <button
            type="button"
            onClick={leave.go}
            className="-mr-2 flex h-9 flex-none cursor-pointer items-center px-2 text-sm font-semibold text-soft underline decoration-white/25 underline-offset-4"
          >
            {leave.label}
          </button>
        ) : null}
      </div>
      <div className="mb-2.5 flex overflow-hidden text-[2.125rem]">
        <CallLine called={run.called} players={players} time={time} isOnTheWay={isOnTheWay} />
      </div>
      <div className="grid auto-cols-fr grid-flow-col gap-[3px] overflow-hidden rounded-lg">
        {previous ? (
          <Part look={dark} isOn={previous.isOn} onPress={previous.go}>
            Previous
          </Part>
        ) : null}
        <Part look={hasRest ? lit : dark} onPress={hasRest ? onPlay : again}>
          {hasRest ? restLabels[rest] : 'Again'}
        </Part>
        <Part look={hasRest ? dark : lit} onPress={onward.go}>
          {onward.label}
        </Part>
      </div>
    </>
  )
}

// steps the replay through a set of moments at the foot of a narrow window, where the picture is too small to carry
// it: what is on and the way out, the string as it lands, and under it the three things a thumb does
export function StepBar({ run, start, ...playing }: StepBarProps) {
  const barRef = useRef<HTMLDivElement>(null)

  useFocusRelease(barRef)

  if (!run && !start) {
    return null
  }

  if (!run) {
    return (
      <div ref={barRef} className={`flex h-16 items-center justify-between gap-3 ${bar}`}>
        <span className="numeric text-[0.9375rem] font-semibold text-soft">{start?.said}</span>
        <button type="button" onClick={start?.advance.go} className={`rounded-lg px-6 ${part} ${lit}`}>
          {start?.advance.label}
        </button>
      </div>
    )
  }

  return (
    <div ref={barRef} className={`pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${bar}`}>
      <RunParts run={run} {...playing} />
    </div>
  )
}
