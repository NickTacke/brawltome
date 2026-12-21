// the shapes every video player uses for these buttons, so they read without a label

export function PlayIcon() {
  return (
    <svg className="btv-icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
    </svg>
  )
}

export function PauseIcon() {
  return (
    <svg className="btv-icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" fill="currentColor" />
    </svg>
  )
}

export function FullscreenIcon({ isFullscreen }: { isFullscreen: boolean }) {
  const corners = isFullscreen ? 'M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4' : 'M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4'

  return (
    <svg className="btv-icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d={corners} fill="none" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  )
}
