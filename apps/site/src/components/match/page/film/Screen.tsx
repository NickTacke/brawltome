import type { ReactNode } from 'react'
import { use, useMemo, useState } from 'react'
import type { Clip } from '../clips/clip'
import { ClipMarksContext, useClipMarks } from '../clips/clip-marks'
import type { MarkPlace } from '../clips/pointing'
import { stillOf } from '../film/still'
import type { PointedFilm } from '../film/use-pointed-film'
import type { MatchReplay } from '../replay/match-replay'
import type { Picture } from '../replay/StillPicture'
import { StillPicture } from '../replay/StillPicture'

export type Screen = {
  film: PointedFilm
  // the clip the picture is of, also once it stands still again
  on: Clip
  // the clips it played last, which pointing at the screen itself plays on
  clips: Clip[]
  restPicture: Picture
}

// one large picture that plays the film it is handed, and stands on the first hit of the clip it played last. before
// anything played that is the clip it rests on
export function useScreen(film: PointedFilm, played: Clip[] | null, rest: Clip, replay: MatchReplay): Screen {
  const [on, setOn] = useState(rest)
  const restClips = useMemo(() => [rest], [rest])
  const [clips, setClips] = useState(restClips)
  const restPicture = useMemo(() => stillOf(replay, on), [replay, on])

  if (film.clip && film.isWhole && film.clip !== on) {
    setOn(film.clip)
  }

  if (played && played !== clips) {
    setClips(played)
  }

  return { film, on, clips, restPicture }
}

type ScreenPictureProps = {
  screen: Screen
  label: string
  // the picture's size and place
  className: string
}

// the picture itself and nothing around it. a new clip cuts in over the last picture, which stays until then, and a film
// that is over cuts to the still under it
export function ScreenPicture({ screen, label, className }: ScreenPictureProps) {
  const { film, restPicture } = screen

  return (
    <span className={`relative block overflow-hidden rounded-md bg-ink ${className}`}>
      <span className="absolute inset-0">
        <StillPicture picture={restPicture} label={label} className="size-full rounded-none" />
      </span>
      <canvas ref={film.draftRef} className="invisible absolute inset-0 size-full" />
      {/* not taken off the page, as a film is made for the size it has there */}
      <canvas ref={film.shownRef} className={`absolute inset-0 size-full ${film.isWhole ? '' : 'invisible'}`} />
      <span className={`absolute inset-x-0 bottom-0 h-[3px] bg-black/40 ${film.isWhole ? '' : 'invisible'}`}>
        <span ref={film.pieceRef} className="block h-full origin-left scale-x-0 bg-strong" />
      </span>
    </span>
  )
}

type ScreenButtonProps = {
  screen: Screen
  // the place of the marks that play in it, so pointing at the screen goes on with what they started
  place: MarkPlace
  // the set the replay steps through from the clip on the screen
  set: Clip[]
  // its width and place
  className: string
  // false where the arrow keys reach it from the marks beside it
  isTabStop?: boolean
  children: ReactNode
}

// the screen as something to press: it plays what it shows in the replay. pointing at it keeps its film going
export function ScreenButton({ screen, place, set, className, isTabStop = true, children }: ScreenButtonProps) {
  const mark = useClipMarks(place)
  const marks = use(ClipMarksContext)
  const index = Math.max(set.indexOf(screen.on), 0)

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label="Play this in the replay"
      className={`block cursor-pointer text-left outline-none focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-default ${className}`}
      {...mark(screen.clips)}
      onClick={(event) => {
        marks?.control.close()
        marks?.play(set, index, event.currentTarget, event.detail === 0)
      }}
    >
      {children}
    </button>
  )
}
