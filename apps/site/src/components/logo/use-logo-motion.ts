import type { RefObject } from 'react'
import { useEffect } from 'react'
import type { LogoFrame } from './logo-frame'
import { logoFrameAt } from './logo-frame'

// after a while in the background the logo goes on from where it was
const longestFrameSec = 0.1
const outlines = ['fire', 'spark', 'tail', 'light'] as const

function painterOf(logo: SVGSVGElement): (frame: LogoFrame) => void {
  const part = (name: string) => logo.querySelector(`[data-logo="${name}"]`)
  const paths = outlines.map((name) => [name, part(name)] as const)
  const [book, sword] = [part('book'), part('sword')]

  return (frame) => {
    for (const [name, path] of paths) {
      path?.setAttribute('d', frame[name])
    }

    book?.setAttribute('transform', `translate(0 ${frame.bookY.toFixed(2)})`)
    sword?.setAttribute('transform', `translate(0 ${frame.swordY.toFixed(2)})`)
  }
}

function isSearching(): boolean {
  return document.body.dataset.searching === 'true'
}

// moves the logo while it is on screen and not behind the search, unless the visitor asked for less motion
export function useLogoMotion(logoRef: RefObject<SVGSVGElement | null>): void {
  useEffect(() => {
    const logo = logoRef.current

    if (!logo || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }

    const paint = painterOf(logo)
    let timeSec = 0
    let beforeMs = 0
    let request = 0

    const move = (nowMs: number) => {
      // the search blurs the logo, which costs more the more often it changes
      if (!isSearching()) {
        timeSec += Math.min((nowMs - beforeMs) / 1000, longestFrameSec)
        paint(logoFrameAt(timeSec))
      }

      beforeMs = nowMs
      request = requestAnimationFrame(move)
    }

    const watcher = new IntersectionObserver((entries) => {
      cancelAnimationFrame(request)

      if (entries.at(-1)?.isIntersecting) {
        beforeMs = performance.now()
        request = requestAnimationFrame(move)
      }
    })

    watcher.observe(logo)

    return () => {
      watcher.disconnect()
      cancelAnimationFrame(request)
    }
  }, [logoRef])
}
