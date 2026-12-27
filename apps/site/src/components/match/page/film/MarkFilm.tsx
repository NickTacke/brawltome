import { use, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatDamage, momentClock } from '../../match-format'
import type { Clip } from '../clips/clip'
import { PointedContext } from '../clips/use-pointing'
import { KoDamage } from '../moments/KoDamage'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import { FilmCanvases } from './FilmCanvases'
import { Pieces } from './Pieces'
import { usePointedFilm } from './use-pointed-film'

const gap = 12
const edge = 8

// over the mark where there is room, or else under it, and never off the window
function placeBy(film: HTMLElement, mark: HTMLElement): void {
  const box = mark.getBoundingClientRect()
  const { offsetWidth: width, offsetHeight: height } = film
  const left = Math.min(Math.max(box.left + box.width / 2 - width / 2, edge), window.innerWidth - width - edge)
  const above = box.top - gap - height
  const top = above >= edge ? above : Math.min(box.bottom + gap, window.innerHeight - height - edge)

  film.style.translate = `${Math.round(left)}px ${Math.round(top)}px`
}

type MarkFilmProps = {
  replay: MatchReplay
  // what led to a clip, in a few words
  captionOf: (clip: Clip) => string
}

// the one small film for the marks of a section, by the mark that is pointed at
export function MarkFilm({ replay, captionOf }: MarkFilmProps) {
  const { pointed } = use(PointedContext)
  const shown = pointed?.place === 'float' ? pointed : null
  const filmRef = useRef<HTMLDivElement>(null)
  const film = usePointedFilm(shown?.clips ?? null, replay)
  const [kept, setKept] = useState<Clip | null>(null)
  const clip = film.clip ?? kept

  if (film.clip && film.clip !== kept) {
    setKept(film.clip)
  }

  useLayoutEffect(() => {
    if (filmRef.current && shown) {
      placeBy(filmRef.current, shown.mark)
    }
  }, [shown, clip])

  if (!clip) {
    return null
  }

  return createPortal(
    <div
      ref={filmRef}
      aria-hidden="true"
      data-open={shown !== null && film.isWhole}
      className="pointer-events-none invisible fixed top-0 left-0 z-40 w-[min(36rem,calc(100vw-1rem))] overflow-hidden rounded-xl bg-raised shadow-[0_0_0_10px_var(--color-ink)] data-[open=true]:visible"
    >
      <FilmCanvases shownRef={film.shownRef} draftRef={film.draftRef} className="aspect-[2/1] w-full" />
      <Pieces count={shown?.clips.length ?? 1} active={film.index} pieceRef={film.pieceRef} />
      <div className="flex min-h-14 items-center gap-3 px-3.5 py-2.5">
        <span className="text-sm text-soft tabular-nums">{momentClock(clip.startMs)}</span>
        <span className="min-w-0 flex-1">
          <MoveChips hits={clip.hits} attacker={clip.attacker} landed={film.landed} />
        </span>
        <span className="text-sm text-soft">{captionOf(clip)}</span>
        {clip.ko ? <KoDamage koDamage={clip.ko.damage} lineHeight="leading-none" /> : null}
        {clip.hits.length > 0 && !clip.ko ? (
          <span className="text-lg leading-none font-bold text-strong tabular-nums">{formatDamage(clip.damage)}</span>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
