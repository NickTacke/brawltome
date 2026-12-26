import type { SummaryPlayer } from '@brawltome/contracts'
import { useRef } from 'react'
import type { TimeStore } from '../../viewer/time-store'
import { useFocusRelease } from '../moments/use-focus-release'
import { CallLine, lettering } from './CallLine'
import { StepKeys } from './StepKeys'
import type { StepRun } from './step-run'
import { useRest } from './use-landed'

type StageCallProps = {
  run: StepRun
  players: SummaryPlayer[]
  time: TimeStore
  // the replay hasn't got to the moment yet, so none of it has happened
  isOnTheWay: boolean
  isHalted: boolean
  onPlay: () => void
}

// in the picture's top left, across from the game's own corner and laid out as that is: one em is a face there, with the
// same room to the edges. it says what is being watched, the string as it lands, and the way on, and stays where it is
// for as long as the set is open, so nothing comes and goes over the fight
export function StageCall({ run, players, time, isOnTheWay, isHalted, onPlay }: StageCallProps) {
  const callRef = useRef<HTMLDivElement>(null)
  const { title, place } = run
  const rest = useRest(time, run.called)

  useFocusRelease(callRef)

  return (
    <div
      ref={callRef}
      className="@container pointer-events-none absolute inset-x-0 top-0 z-10 aspect-video max-lg:hidden sideways:block"
    >
      <div className="absolute top-[0.2em] left-[0.4em] flex flex-col items-start text-[max(1.5rem,3.67cqw)]">
        <p className={`text-[max(0.875rem,0.35em)] leading-none font-bold ${lettering}`}>
          {title}
          {place ? <span className="numeric ml-[0.5em]">{`${place.index + 1}/${place.count}`}</span> : null}
        </p>
        <span className="mt-[0.12em] flex">
          <CallLine called={run.called} players={players} time={time} isOnTheWay={isOnTheWay} />
        </span>
        <span className="mt-[0.17em] flex">
          <StepKeys {...run} isHalted={isHalted} rest={isOnTheWay ? null : rest} onPlay={onPlay} />
        </span>
      </div>
    </div>
  )
}
