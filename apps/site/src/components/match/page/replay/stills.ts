import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { createContext } from 'react'

export type ArtState = 'loading' | 'ready' | 'failed'

type Stills = {
  // the replay's viewer, which draws the page's pictures too; null until it can
  viewer: ReplayViewerHandle | null
  // false for a match that can't be drawn, so nothing leaves room for a picture that never comes
  canDraw: boolean
  // a picture drawn before the match's own art was there is drawn again once it is
  artState: ArtState
}

export const StillsContext = createContext<Stills>({ viewer: null, canDraw: true, artState: 'loading' })

// art a picture needs is asked for when it is first drawn, and arrives a little later
export const REDRAW_EVERY_MS = 300

// sharper than this costs memory and shows nothing more
const mostPixelRatio = 2

// false for a canvas that has no size on the page yet
export function fitToBox(canvas: HTMLCanvasElement): boolean {
  const ratio = Math.min(window.devicePixelRatio || 1, mostPixelRatio)
  const width = Math.round(canvas.clientWidth * ratio)
  const height = Math.round(canvas.clientHeight * ratio)

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }

  return width > 0 && height > 0
}
