import { ChevronLeft, ChevronRight, PanelBottomClose, PanelBottomOpen, Pause, Play } from 'lucide-react'
import type { RefObject } from 'react'
import { IconTooltip, iconTooltipParent } from '../../IconTooltip'
import { formatClock } from '../match-format'
import type { LanesFold } from './use-lanes-fold'
import type { Playback } from './use-playback'
import { playbackSpeeds } from './use-playback'

// phone:size-11 is a finger's size
const barButton =
  'flex size-7 shrink-0 phone:size-11 cursor-pointer items-center justify-center rounded-md text-soft transition-colors hover:bg-raised hover:text-strong disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent'

// a step in time while watching, a step to a stop in a review
export type Stepping = {
  backLabel: string
  onLabel: string
  canStepBack: boolean
  canStepOn: boolean
  onStep: (direction: -1 | 1) => void
}

// index is -1 before the first stop
export type StopCount = { index: number; total: number; onReplay: () => void }

type StepButtonProps = { label: string; keyName: string; isEnabled: boolean; onPress: () => void; isOn: boolean }

function StepButton({ label, keyName, isEnabled, onPress, isOn }: StepButtonProps) {
  const Icon = isOn ? ChevronRight : ChevronLeft

  return (
    <button
      type="button"
      aria-label={label}
      title={`${label} (${keyName})`}
      disabled={!isEnabled}
      onClick={onPress}
      className={barButton}
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  )
}

type TransportButtonsProps = { playback: Playback; stepping: Stepping }

function TransportButtons({ playback, stepping }: TransportButtonsProps) {
  const playLabel = playback.isPlaying ? 'Pause' : 'Play'
  const PlayIcon = playback.isPlaying ? Pause : Play

  return (
    <div className="flex items-center gap-0.5">
      <StepButton
        label={stepping.backLabel}
        keyName="←"
        isEnabled={stepping.canStepBack}
        onPress={() => stepping.onStep(-1)}
        isOn={false}
      />
      <button
        type="button"
        aria-label={playLabel}
        title={`${playLabel} (Space)`}
        onClick={playback.toggle}
        className={`${barButton} size-8 bg-raised text-strong hover:bg-line`}
      >
        <PlayIcon className="size-4 phone:size-5" aria-hidden="true" />
      </button>
      <StepButton
        label={stepping.onLabel}
        keyName="→"
        isEnabled={stepping.canStepOn}
        onPress={() => stepping.onStep(1)}
        isOn
      />
    </div>
  )
}

type ReplayClockProps = {
  playback: Playback
  hasLength: boolean
}

function ReplayClock({ playback, hasLength }: ReplayClockProps) {
  return (
    <span className="shrink-0 font-mono text-xs text-soft tabular-nums">
      <span className="text-strong">{formatClock(playback.timeMs)}</span>
      {hasLength ? <span> / {formatClock(playback.durationMs)}</span> : null}
    </span>
  )
}

// a menu would be cut off by the stage's edge, so the button steps through the speeds
export function SpeedButton({ playback }: { playback: Playback }) {
  const { speed, setSpeed } = playback
  const next = playbackSpeeds[(playbackSpeeds.indexOf(speed) + 1) % playbackSpeeds.length] ?? 1

  return (
    <button
      type="button"
      aria-label={`Speed ${speed}×, switch to ${next}×`}
      onClick={() => setSpeed(next)}
      className={`${barButton} w-auto min-w-7 px-1 font-mono text-xs font-semibold text-strong`}
    >
      {speed}×
    </button>
  )
}

type FoldButtonProps = {
  fold: LanesFold
  isAlongTop: boolean
  buttonRef?: RefObject<HTMLButtonElement | null>
}

export function FoldButton({ fold, isAlongTop, buttonRef }: FoldButtonProps) {
  const label = fold.isFolded ? 'Show timeline' : 'Hide timeline'
  const Icon = fold.isFolded ? PanelBottomOpen : PanelBottomClose
  const name = `${label} (T)`

  // along the bottom the button sits in the screen's corner, so the tooltip opens above it and inwards
  const tooltip = isAlongTop ? <IconTooltip label={name} /> : <IconTooltip label={name} align="end" side="above" />

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-keyshortcuts="T"
      onClick={fold.toggle}
      className={`${iconTooltipParent} ${barButton}`}
    >
      <Icon className="size-4 phone:size-5" aria-hidden="true" />
      {tooltip}
    </button>
  )
}

function StopCountButton({ count }: { count: StopCount }) {
  return (
    <button
      type="button"
      aria-label="Replay this stop"
      title="Replay this stop (R)"
      disabled={count.index < 0}
      onClick={count.onReplay}
      className="cursor-pointer rounded-md bg-white/[0.07] px-1.5 py-0.5 text-xs leading-4 font-semibold whitespace-nowrap text-strong tabular-nums transition-colors hover:bg-white/[0.14] disabled:cursor-default disabled:hover:bg-white/[0.07] phone:min-h-11 phone:px-2.5"
    >
      {count.index + 1}
      <span className="font-normal text-soft">&nbsp;of {count.total}</span>
    </button>
  )
}

type TransportColumnProps = TransportButtonsProps & {
  // null while watching
  count: StopCount | null
  // in the folded lanes' low bar
  isRow: boolean
}

// a review swaps the clock's length for the stop count, so the corner keeps its width and the lanes never move
export function TransportColumn({ playback, stepping, count, isRow }: TransportColumnProps) {
  const direction = isRow ? 'flex-row gap-2' : 'flex-col gap-1 phone:flex-row phone:gap-2'

  return (
    <div className={`flex items-center ${direction}`}>
      <TransportButtons playback={playback} stepping={stepping} />
      <div className="flex h-5 items-center gap-1.5 phone:h-11 phone:gap-2">
        <ReplayClock playback={playback} hasLength={count === null} />
        {count ? <StopCountButton count={count} /> : null}
      </div>
    </div>
  )
}
