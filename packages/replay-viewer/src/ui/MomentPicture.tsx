import { useEffect, useRef } from 'react'
import { useLatest } from '../hooks/use-latest'

// art that is still on its way is asked for again this often, and less often once it took this many times
const againMs = 200
const quickTries = 50
const laterMs = 1000

// as large as it shows on a sharp screen
const largeSize = { width: 400, height: 225 }

type MomentPictureProps = { draw: (canvas: HTMLCanvasElement) => boolean; size?: { width: number; height: number } }

// a still of the match in a menu, drawn once its art is there
export function MomentPicture({ draw, size = largeSize }: MomentPictureProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawRef = useLatest(draw)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>

    const attempt = (tries: number) => {
      const canvas = canvasRef.current

      if (canvas && !drawRef.current(canvas)) {
        timer = setTimeout(() => attempt(tries + 1), tries < quickTries ? againMs : laterMs)
      }
    }

    // after the menu itself, as many pictures take longer than a frame
    timer = setTimeout(() => attempt(1))

    return () => clearTimeout(timer)
  }, [drawRef])

  return <canvas ref={canvasRef} className="btv-save-picture" {...size} aria-hidden="true" />
}
