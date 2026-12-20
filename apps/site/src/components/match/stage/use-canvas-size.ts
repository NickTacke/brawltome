import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

// CSS pixels
export type CanvasSize = { width: number; height: number }

// the size is read only on resize, as reading it while rendering forces the browser to lay the page out again
export function useCanvasSize(canvasRef: RefObject<HTMLCanvasElement | null>): CanvasSize | null {
  const [size, setSize] = useState<CanvasSize | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas) {
      return
    }

    const observer = new ResizeObserver(() => {
      const ratio = window.devicePixelRatio || 1

      canvas.width = Math.round(canvas.clientWidth * ratio)
      canvas.height = Math.round(canvas.clientHeight * ratio)
      setSize({ width: canvas.clientWidth, height: canvas.clientHeight })
    })

    observer.observe(canvas)

    return () => observer.disconnect()
  }, [canvasRef])

  return size
}
