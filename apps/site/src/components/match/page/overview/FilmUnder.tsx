import { useEffect, useRef } from 'react'
import type { FilmBodyProps } from './FilmBody'
import { FilmBody } from './FilmBody'

type FilmUnderProps = Omit<FilmBodyProps, 'isShown' | 'look'>

// the film under its player's panel, where the window is too narrow for it to float. it opens on a press, so it
// comes into the window when it does
export function FilmUnder(props: FilmUnderProps) {
  const filmRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    filmRef.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  return (
    <div
      ref={filmRef}
      aria-hidden="true"
      className="scroll-my-3 overflow-hidden rounded-xl bg-raised ring-1 ring-white/10"
    >
      <FilmBody {...props} isShown look="under" />
    </div>
  )
}
