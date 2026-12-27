import type { SummaryPlayer } from '@brawltome/contracts'
import type { TimeStore } from '../../viewer/time-store'
import { CallLine } from './CallLine'
import { StageTitle } from './StageTitle'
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
  isFullscreen: boolean
  onPlay: () => void
}

// what is being watched, the string as it lands, and the way on. it stays for as long as the set is open, so nothing
// comes and goes over the fight
export function StageCall({ run, players, time, isOnTheWay, isHalted, isFullscreen, onPlay }: StageCallProps) {
  const { title, place } = run
  const rest = useRest(time, run.called)

  return (
    <>
      <StageTitle>
        {title}
        {place ? <span className="numeric ml-[0.5em]">{`${place.index + 1}/${place.count}`}</span> : null}
      </StageTitle>
      <span className="mt-[0.12em] flex">
        <CallLine called={run.called} players={players} time={time} isOnTheWay={isOnTheWay} />
      </span>
      <span className="mt-[0.17em] flex">
        <StepKeys
          {...run}
          isHalted={isHalted}
          rest={isOnTheWay ? null : rest}
          isFullscreen={isFullscreen}
          onPlay={onPlay}
        />
      </span>
    </>
  )
}
