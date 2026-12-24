import { useEffect, useState } from 'react'
import type { ChartShape } from './chart-shape'
import { shapeBetween } from './chart-shape'

const glideMs = 480

type Glide = { from: ChartShape; to: ChartShape; progress: number }

function ease(t: number): number {
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
}

function isStill(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function shapeNow({ from, to, progress }: Glide): ChartShape {
  return progress === 1 ? to : shapeBetween(from, to, progress)
}

// a new line starts from what is on screen, also in the middle of a glide, and its axis moves on the same clock
export function useShapeGlide(target: ChartShape): Glide & { shape: ChartShape } {
  const [glide, setGlide] = useState<Glide>({ from: target, to: target, progress: 1 })
  const isNew = glide.to !== target
  const current = isNew ? { from: shapeNow(glide), to: target, progress: 0 } : glide

  if (isNew) {
    setGlide(current)
  }

  useEffect(() => {
    const startedAt = performance.now()
    let frame = 0

    function move(now: number) {
      const t = isStill() ? 1 : Math.min((now - startedAt) / glideMs, 1)

      setGlide((latest) => (latest.to === target && latest.progress < 1 ? { ...latest, progress: ease(t) } : latest))

      if (t < 1) {
        frame = requestAnimationFrame(move)
      }
    }

    frame = requestAnimationFrame(move)

    return () => cancelAnimationFrame(frame)
  }, [target])

  return { ...current, shape: shapeNow(current) }
}
