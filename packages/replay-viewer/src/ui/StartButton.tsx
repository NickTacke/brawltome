import { PlayIcon } from './icons'

// a turning rim shows this much of itself
const turningShare = 0.25
// how far the rim runs ahead of what has loaded, so it keeps moving between two files
const headStart = 0.12

// how full the rim is drawn, 0 to 1
function shownShare(isWaiting: boolean, share: number | undefined): number {
  if (!isWaiting) {
    return 1
  }

  return share === undefined ? turningShare : share + (1 - share) * headStart
}

type RimProps = { isWaiting: boolean; share?: number }

// the rim of the button: as full as share says, or a part of it going round when that isn't known
function Rim({ isWaiting, share }: RimProps) {
  const offset = 100 - shownShare(isWaiting, share) * 100

  return (
    <svg
      className="btv-start-rim"
      viewBox="0 0 56 56"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      aria-hidden="true"
      data-shown={isWaiting}
      data-turning={isWaiting && share === undefined}
    >
      <circle cx="28" cy="28" r="25" strokeOpacity="0.22" />
      <circle className="btv-start-arc" cx="28" cy="28" r="25" pathLength="100" style={{ strokeDashoffset: offset }} />
    </svg>
  )
}

// the button as it stands there before there is a match to press it for
export function StartMark() {
  return (
    <span className="btv-start" aria-hidden="true">
      <PlayIcon />
    </span>
  )
}

type StartButtonProps = RimProps & {
  // pressed while the match can't play yet: it plays once it can
  isPlaying: boolean
  isLeaving: boolean
  onClick: () => void
}

export function StartButton({ isWaiting, share, isPlaying, isLeaving, onClick }: StartButtonProps) {
  return (
    <button
      type="button"
      className="btv-start"
      aria-label="Play match"
      aria-pressed={isWaiting ? isPlaying : undefined}
      data-pressed={isPlaying}
      data-leaving={isLeaving}
      disabled={isLeaving}
      onClick={onClick}
    >
      <PlayIcon />
      <Rim isWaiting={isWaiting} share={share} />
    </button>
  )
}
