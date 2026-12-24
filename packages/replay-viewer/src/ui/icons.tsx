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

// a film's frame, since a page has its own downloads with an arrow
export function VideoIcon() {
  return (
    <svg className="btv-icon" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="15" rx="3" {...line} />
      <path d="M7.5 4.5v15M16.5 4.5v15M3 9.5h4.5M3 14.5h4.5M16.5 9.5H21M16.5 14.5H21" {...line} />
    </svg>
  )
}

export function CheckIcon() {
  return (
    <svg className="btv-icon btv-check" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" {...line} strokeWidth={2} />
    </svg>
  )
}
