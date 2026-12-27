import { useCallback, useState } from 'react'
import type { Clip } from '../clips/clip'
import type { FilmView } from '../film/film-loop'
import type { FilmRefs } from '../film/use-film'
import { useFilm } from '../film/use-film'
import type { MatchReplay } from '../replay/match-replay'

type Turn = { of: Clip[]; index: number }

export type DodgeFilm = FilmRefs & {
  // which of the clips the picture is at, playing or not
  index: number
  // a whole picture of the film is on show
  isWhole: boolean
}

// plays the clips one after the other while that is asked for, and stays at the one it was at when it is not. other
// clips begin at their first
export function useDodgeFilm(clips: Clip[], isAsked: boolean, replay: MatchReplay, viewAt: FilmView): DodgeFilm {
  const [turn, setTurn] = useState<Turn>({ of: clips, index: 0 })
  const goOn = useCallback(() => setTurn(({ of, index }) => ({ of, index: (index + 1) % Math.max(of.length, 1) })), [])

  if (turn.of !== clips) {
    setTurn({ of: clips, index: 0 })
  }

  const index = turn.of === clips ? turn.index : 0
  const clip = isAsked ? (clips[index] ?? null) : null
  const film = useFilm({ clip, replay, onEnd: goOn, viewAt })

  return { ...film, index, isWhole: clip !== null && film.wholeOf !== null }
}
