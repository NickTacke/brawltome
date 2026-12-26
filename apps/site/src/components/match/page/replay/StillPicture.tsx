import type { StillOptions } from '@brawltome/replay-viewer'
import type { ReactNode } from 'react'
import { use, useEffect, useRef } from 'react'
import { fitToBox, REDRAW_EVERY_MS, StillsContext } from './stills'
import { useNearView } from './use-near-view'

// a picture is made for the shape and width its canvas turns out to have, so a flight fits in it whole and a film
// over it can start on the same picture
export type Picture = (aspectRatio: number, widthPx: number) => StillOptions | null

type StillCanvasProps = {
  // keep it the same between renders
  picture: Picture
  label: string
}

// draws the picture once it is near the screen, and again when its size changes
function StillCanvas({ picture, label }: StillCanvasProps) {
  const { viewer, artState, looksChanged } = use(StillsContext)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isNear = useNearView(canvasRef)

  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas || !viewer || !isNear) {
      return
    }

    let timer: ReturnType<typeof setTimeout> | undefined

    const draw = () => {
      clearTimeout(timer)

      const options = fitToBox(canvas) ? picture(canvas.width / canvas.height, canvas.clientWidth) : null

      if (options && !viewer.drawStill(canvas, options)) {
        timer = setTimeout(draw, REDRAW_EVERY_MS)
      }
    }

    const observer = new ResizeObserver(draw)

    observer.observe(canvas)

    return () => {
      observer.disconnect()
      clearTimeout(timer)
    }
  }, [viewer, picture, isNear, artState, looksChanged])

  return <canvas ref={canvasRef} role="img" aria-label={label} className="block size-full" />
}

type StillPictureProps = StillCanvasProps & {
  // its size and place
  className: string
  // what lies over it, such as its film
  children?: ReactNode
}

// a moment of the match in its own art. a match that can't be drawn has none
export function StillPicture({ className, children, ...still }: StillPictureProps) {
  const { canDraw } = use(StillsContext)

  if (!canDraw) {
    return null
  }

  return (
    <span className={`relative block overflow-hidden rounded-md bg-raised ${className}`}>
      <StillCanvas {...still} />
      {children}
    </span>
  )
}
