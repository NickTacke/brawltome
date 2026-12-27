// drawn on one 24 grid with one round line, so they read as a set beside each other

const line = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

export function PlayIcon() {
  return (
    <svg className="btv-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 5.2v13.6a1 1 0 0 0 1.52.85l11-6.8a1 1 0 0 0 0-1.7l-11-6.8A1 1 0 0 0 7 5.2z" fill="currentColor" />
    </svg>
  )
}

export function PauseIcon() {
  return (
    <svg className="btv-icon" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="4" width="5" height="16" rx="1.5" fill="currentColor" />
      <rect x="14" y="4" width="5" height="16" rx="1.5" fill="currentColor" />
    </svg>
  )
}

export function PreviousIcon() {
  return (
    <svg className="btv-icon" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4.5" y="5" width="3" height="14" rx="1.2" fill="currentColor" />
      <path
        d="M19.5 6.1v11.8a1 1 0 0 1-1.54.84l-8.9-5.9a1 1 0 0 1 0-1.68l8.9-5.9a1 1 0 0 1 1.54.84z"
        fill="currentColor"
      />
    </svg>
  )
}

export function NextIcon() {
  return (
    <svg className="btv-icon" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="16.5" y="5" width="3" height="14" rx="1.2" fill="currentColor" />
      <path
        d="M4.5 6.1v11.8a1 1 0 0 0 1.54.84l8.9-5.9a1 1 0 0 0 0-1.68l-8.9-5.9a1 1 0 0 0-1.54.84z"
        fill="currentColor"
      />
    </svg>
  )
}

export function SoundIcon({ isOn }: { isOn: boolean }) {
  return (
    <svg className="btv-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" {...line} />
      <path d={isOn ? 'M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11' : 'M16 9.5l5 5M21 9.5l-5 5'} {...line} />
    </svg>
  )
}

export function MusicIcon({ isOn }: { isOn: boolean }) {
  return (
    <svg className="btv-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 17.5V6l10-2v11.5" {...line} />
      <circle cx="6.5" cy="17.5" r="2.5" {...line} />
      <circle cx="16.5" cy="15.5" r="2.5" {...line} />
      {isOn ? null : <path d="M4 4l16 16" {...line} />}
    </svg>
  )
}

export function ViewIcon() {
  return (
    <svg className="btv-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 8h9M18 8h3M3 16h3M12 16h9" {...line} />
      <circle cx="15" cy="8" r="3" {...line} />
      <circle cx="9" cy="16" r="3" {...line} />
    </svg>
  )
}

export function FullscreenIcon({ isFullscreen }: { isFullscreen: boolean }) {
  const corners = isFullscreen
    ? 'M9 3v4a2 2 0 0 1-2 2H3M15 3v4a2 2 0 0 0 2 2h4M9 21v-4a2 2 0 0 0-2-2H3M15 21v-4a2 2 0 0 1 2-2h4'
    : 'M9 3H6a3 3 0 0 0-3 3v3M15 3h3a3 3 0 0 1 3 3v3M9 21H6a3 3 0 0 1-3-3v-3M15 21h3a3 3 0 0 0 3-3v-3'

  return (
    <svg className="btv-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={corners} {...line} />
    </svg>
  )
}
