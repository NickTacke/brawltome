import type { SummaryPlayer } from '@brawltome/contracts'
import type { ReactNode } from 'react'
import { useRef } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import { useFocusRelease } from '../moments/use-focus-release'
import { CallLine } from './CallLine'
import type { StepRun } from './step-run'

const bar = 'bg-raised px-3 lg:hidden max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30'
const part = 'flex h-12 cursor-pointer items-center justify-center text-base font-bold whitespace-nowrap'
const dark = 'bg-white/[0.08] text-strong active:bg-white/[0.14]'
const lit = 'bg-strong text-ink active:bg-white'
const off = 'bg-white/[0.08] text-soft/50'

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

type StepBarProps = {
  // null before the first moment was played
  run: StepRun | null
  // what there is to go through, where it can be started from here
  start: { count: number; go: () => void } | null
  players: SummaryPlayer[]
  time: TimeStore
  isOnTheWay: boolean
}

// steps the replay through a set of moments at the foot of a narrow window, where the picture is too small to carry
// it: what is on and the way out, the string as it lands, and under it the three things a thumb does
export function StepBar({ run, start, players, time, isOnTheWay }: StepBarProps) {
  const barRef = useRef<HTMLDivElement>(null)

  useFocusRelease(barRef)

  if (!run && !start) {
    return null
  }

  if (!run) {
    return (
      <div ref={barRef} className={`flex h-16 items-center justify-between gap-3 ${bar}`}>
        <span className="numeric text-[0.9375rem] font-semibold text-soft">{start?.count} moments</span>
        <button type="button" onClick={start?.go} className={`rounded-lg px-6 ${part} ${lit}`}>
          Start review
        </button>
      </div>
    )
  }

  const { title, place, onward, again, previous, leave } = run

  return (
    <div ref={barRef} className={`pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${bar}`}>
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
        <Part look={dark} onPress={again}>
          Again
        </Part>
        <Part look={lit} onPress={onward.go}>
          {onward.label}
        </Part>
      </div>
    </div>
  )
}
