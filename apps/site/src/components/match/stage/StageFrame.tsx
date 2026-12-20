import type { ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { frameAspect } from './play-camera'
import type { Fullscreen } from './use-fullscreen'
import type { StageControlsState } from './use-stage-controls'

const fullscreenFrame = '@container flex items-center justify-center bg-black'
// for a browser that can't fill the screen
const overlaidFrame = 'fixed inset-0 z-[100]'
// past the page's px-6 gutter
const phoneBleed = 'phone:-mx-6'
// back with the controls when the keyboard or an open menu brings them, see shownOnStage
const pointerHidden = '[&:not(:has(:focus-visible,[aria-expanded=true]))]:cursor-none'

type StageFrameProps = {
  frameRef: RefObject<HTMLDivElement | null>
  fullscreen: Fullscreen
  controls: StageControlsState
  children: ReactNode
}

export function StageFrame({ frameRef, fullscreen, controls, children }: StageFrameProps) {
  const frameLook = fullscreen.isOn ? `${fullscreenFrame} ${fullscreen.isOverlay ? overlaidFrame : ''}` : ''
  // letterboxed at the game's screen shape
  const stageSize = fullscreen.isOn ? { width: `min(100%, calc(100dvh * ${frameAspect}))` } : undefined
  const isPointerHidden = fullscreen.isOn && !controls.isShown
  const stageLook = fullscreen.isOn ? '' : phoneBleed

  const frame = (
    <div ref={frameRef} className={`min-w-0 ${frameLook}`}>
      <div {...controls.stage} style={stageSize} className={`${stageLook} ${isPointerHidden ? pointerHidden : ''}`}>
        {children}
      </div>
    </div>
  )

  // a transformed ancestor, like the wide page's centring, would contain a fixed frame, so the overlay hangs from body
  return fullscreen.isOverlay ? createPortal(frame, document.body) : frame
}
