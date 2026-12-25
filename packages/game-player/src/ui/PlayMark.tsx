type PlayMarkProps = { isActive: boolean; percent: number }

// the game still has to start once its files are in, so the ring has a bit left for that
const filesShare = 0.85

function filled({ isActive, percent }: PlayMarkProps): number {
  if (!isActive) {
    return 0
  }

  return percent >= 100 ? 100 : percent * filesShare
}

// in the middle of the picture: a play button, whose rim fills while the game loads
export function PlayMark(props: PlayMarkProps) {
  return (
    <span className="btg-mark" aria-hidden="true">
      <svg className="btg-mark-play" viewBox="0 0 24 24">
        <path d="M7 5.2v13.6a1 1 0 0 0 1.52.85l11-6.8a1 1 0 0 0 0-1.7l-11-6.8A1 1 0 0 0 7 5.2z" fill="currentColor" />
      </svg>
      <svg className="btg-mark-ring" viewBox="0 0 44 44" fill="none" stroke="currentColor" strokeWidth="2.5">
        <circle cx="22" cy="22" r="16" strokeOpacity="0.25" />
        <circle
          className="btg-mark-arc"
          cx="22"
          cy="22"
          r="16"
          pathLength="100"
          data-last={props.percent >= 100}
          style={{ strokeDashoffset: 100 - filled(props) }}
        />
      </svg>
    </span>
  )
}
