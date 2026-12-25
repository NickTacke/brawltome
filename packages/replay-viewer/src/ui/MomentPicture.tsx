import { useEffect, useRef } from 'react'
import { useLatest } from '../hooks/use-latest'

// art that is still on its way is asked for again this often, and given up on after this many times
const againMs = 200
const mostTries = 50

// as large as it shows on a sharp screen
const widthPx = 400
const heightPx = 225

// a still of the match in the save menu, drawn once its art is there
export function MomentPicture({ draw }: { draw: (canvas: HTMLCanvasElement) => boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawRef = useLatest(draw)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>

    const attempt = (tries: number) => {
      const canvas = canvasRef.current

      if (canvas && !drawRef.current(canvas) && tries < mostTries) {
        timer = setTimeout(() => attempt(tries + 1), againMs)
      }
    }

    attempt(1)

    return () => clearTimeout(timer)
  }, [drawRef])

  return <canvas ref={canvasRef} className="btv-save-picture" width={widthPx} height={heightPx} aria-hidden="true" />
}
