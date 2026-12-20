type ScrollRoot = { style: { overflowAnchor: string } }

// a little longer than the 300ms show more transition
const panelAnimationMs = 400

let restoreTimer: ReturnType<typeof setTimeout> | undefined

// with anchoring on, a reader scrolled to the footer sees the browser scroll every frame to keep the button in place
export function pauseScrollAnchoring(root: ScrollRoot = document.documentElement, durationMs = panelAnimationMs) {
  clearTimeout(restoreTimer)
  root.style.overflowAnchor = 'none'

  restoreTimer = setTimeout(() => {
    root.style.overflowAnchor = ''
  }, durationMs)
}
