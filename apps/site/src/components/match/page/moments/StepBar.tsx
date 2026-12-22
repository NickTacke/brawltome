import type { SummaryPlayer } from '@brawltome/contracts'
import { AltArrowLeft, AltArrowRight, Restart } from '@solar-icons/react'
import type { ReactNode } from 'react'
import { leadEvidence } from '../../review/moment-text'
import type { MatchStory, StoryMoment } from '../match-story'
import type { MomentDrive } from './use-moment-drive'

type StepButtonProps = { label: string; keyName: string; onPress: () => void; children: ReactNode }

function StepButton({ label, keyName, onPress, children }: StepButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={`${label} (${keyName})`}
      onClick={onPress}
      className="flex size-8 cursor-pointer items-center justify-center rounded-md text-soft transition-colors hover:bg-raised hover:text-strong max-lg:size-10"
    >
      {children}
    </button>
  )
}

// what the victim was doing when the opening began
function beginningOf(moment: StoryMoment | undefined, players: SummaryPlayer[]): string {
  const victim = players.find((player) => player.slot === moment?.victim)?.name
  const evidence = moment ? leadEvidence(moment.lead) : ''

  return victim && evidence ? `${victim}: ${evidence.charAt(0).toLowerCase()}${evidence.slice(1)}` : ''
}

type StepBarProps = {
  story: MatchStory
  drive: MomentDrive
  index: number
  // false while the replay loads: the bar keeps its room and shows nothing to press
  isLive: boolean
}

// one opening back or on, and whether the replay halts on each
export function StepBar({ story, drive, index, isLive }: StepBarProps) {
  const { shown, isStopping } = drive
  // with a filter on, the last one of the list the replay has been through
  const place = shown.findLastIndex((moment) => moment.index <= index)

  return (
    <div className="shrink-0 border-t border-line/50 px-2 pt-1.5 pb-2">
      <p className="h-5 truncate px-2 text-[0.8125rem] leading-5 text-soft">
        {beginningOf(shown[place], story.players)}
      </p>
      <div className={`flex items-center ${isLive ? '' : 'invisible'}`}>
        <StepButton label="Previous opening" keyName="P" onPress={() => drive.step(-1)}>
          <AltArrowLeft className="size-5" aria-hidden />
        </StepButton>
        <span className="min-w-16 text-center text-[0.8125rem] font-semibold text-strong tabular-nums">
          {place >= 0 ? place + 1 : '–'}
          <span className="font-normal text-soft"> / {shown.length}</span>
        </span>
        <StepButton label="Next opening" keyName="N" onPress={() => drive.step(1)}>
          <AltArrowRight className="size-5" aria-hidden />
        </StepButton>
        <StepButton label="Watch it again" keyName="R" onPress={drive.replay}>
          <Restart className="size-[1.125rem]" aria-hidden />
        </StepButton>
        <button
          type="button"
          aria-pressed={isStopping}
          title="Stop at every opening"
          onClick={drive.switchStopping}
          className={`mr-1 ml-auto h-8 cursor-pointer rounded-md border px-3 text-[0.8125rem] font-semibold transition-colors max-lg:h-10 ${isStopping ? 'border-transparent bg-raised text-strong' : 'border-line text-soft hover:text-strong'}`}
        >
          Review
        </button>
      </div>
    </div>
  )
}
