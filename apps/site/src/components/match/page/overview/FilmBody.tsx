import { use, useEffect } from 'react'
import type { Clip } from '../clips/clip'
import { FilmCanvases } from '../film/FilmCanvases'
import { Pieces } from '../film/Pieces'
import { useFilm } from '../film/use-film'
import type { MatchReplay } from '../replay/match-replay'
import { StillsContext } from '../replay/stills'
import type { StripLook, StripTurn } from './FilmStrip'
import { FilmStrip } from './FilmStrip'
import type { FilmCell } from './film-cell'
import { clipsOf } from './film-cell'
import type { FilmPart } from './films'
import { litCellOf } from './films'
import { useCellTurn } from './use-cell-turn'

// whether the film has a picture: the replay is there, can be drawn, and a cell has a moment
export function useHasPicture(cells: FilmCell[], replay: MatchReplay | null): boolean {
  const { viewer, canDraw } = use(StillsContext)

  return replay !== null && viewer !== null && canDraw && cells.some(({ clip }) => clip !== null)
}

// the floating film's picture is as high as the window lets it be. under a panel it has the replay's own shape, and
// is lower where that would fill the window
const pictures: Record<StripLook, string> = {
  beside: 'h-(--picture-height) w-full',
  under: 'aspect-video max-h-[46vh] w-full',
}

export type FilmBodyProps = {
  slot: number
  part: FilmPart
  cells: FilmCell[]
  replay: MatchReplay | null
  // false once it has closed, when nothing is drawn any more
  isShown: boolean
  look: StripLook
  // plays the film's moments in the replay, from the one at index
  onPress: (clips: Clip[], index: number) => void
  // its first whole picture is on show, before which a floating film has nothing to open with
  onWhole?: () => void
}

// one part of the board told in full: the moment itself moving, wide, and under it the facts. before the replay is
// there it is the facts alone
export function FilmBody({ slot, part, cells, replay, isShown, look, onPress, onWhole }: FilmBodyProps) {
  const hasPicture = useHasPicture(cells, replay)
  const { active, clip, point, goOn } = useCellTurn(cells, part.topic === 'stocks' ? part.at : null)
  const film = useFilm({ clip: isShown && hasPicture ? clip : null, replay, onEnd: goOn })
  const { landed } = film
  const isWhole = film.wholeOf !== null
  const clips = clipsOf(cells)

  useEffect(() => {
    if (isWhole) {
      onWhole?.()
    }
  }, [isWhole, onWhole])

  const turn: StripTurn = {
    active: hasPicture ? litCellOf(part.topic, active, landed, cells.length) : null,
    point,
    press: (index) => onPress(clips, Math.max(clips.indexOf(cells[index]?.clip ?? clips[0]), 0)),
    canPlay: (index) => replay !== null && (cells[index]?.clip ?? null) !== null,
  }

  return (
    <>
      {hasPicture ? (
        <div data-film-picture className="bg-ink">
          <FilmCanvases shownRef={film.shownRef} draftRef={film.draftRef} className={pictures[look]} />
          <Pieces count={clips.length} active={clip ? clips.indexOf(clip) : null} pieceRef={film.pieceRef} />
        </div>
      ) : null}
      <FilmStrip cells={cells} slot={slot} turn={turn} look={look} />
    </>
  )
}
