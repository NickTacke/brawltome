import type { RefObject } from 'react'
import { useRef } from 'react'
import type { ArtAdapter } from '../art-adapter'
import { useIsomorphicLayoutEffect } from './use-latest'

const fadeMs = 320

function prefersStill(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

// when other art takes the match over, the frame the old art drew last fades out over the new one, so the match
// changes its look without a cut. declared before the frame is drawn, which is what leaves the old frame to copy
export function useTakeOver(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  fadeRef: RefObject<HTMLCanvasElement | null>,
  drawn: ArtAdapter | null,
): void {
  const previousRef = useRef(drawn)

  useIsomorphicLayoutEffect(() => {
    const previous = previousRef.current
    const canvas = canvasRef.current
    const fade = fadeRef.current

    previousRef.current = drawn

    if (!previous || !drawn || previous === drawn || !canvas || !fade || canvas.width === 0 || prefersStill()) {
      return
    }

    // a canvas without a size holds no picture, which gives the copied frame back once it has faded
    const release = () => {
      fade.width = 0
      fade.height = 0
    }

    fade.width = canvas.width
    fade.height = canvas.height
    fade.getContext('2d')?.drawImage(canvas, 0, 0)

    const fading = fade.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: fadeMs, easing: 'ease-out' })

    if (!fading) {
      release()

      return
    }

    fading.onfinish = release

    // ended, not cancelled: a cancelled animation rejects a promise nobody holds
    return () => {
      fading.onfinish = null
      fading.finish()
      release()
    }
  }, [canvasRef, fadeRef, drawn])
}
