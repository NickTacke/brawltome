import { use, useEffect, useState } from 'react'
import type { Clip } from '../clips/clip'
import { PointedContext } from '../clips/use-pointing'
import type { MatchReplay } from '../replay/match-replay'
import { useClipTurn } from './use-clip-turn'
import type { FilmRefs } from './use-film'
import { useFilm } from './use-film'

export type PointedFilm = FilmRefs & {
  // the clip that is on, and which of the mark's clips it is
  clip: Clip | null
  index: number
  landed: number
  // a whole picture of it is on show
  isWhole: boolean
}

// plays the clips of the mark that is pointed at, one after the other. null plays nothing, but a clip that is on plays to
// its end first, or its picture would stop mid-swing
export function usePointedFilm(clips: Clip[] | null, replay: MatchReplay | null): PointedFilm {
  const { onClip } = use(PointedContext)
  const [playing, setPlaying] = useState(clips)

  if (clips && clips !== playing) {
    setPlaying(clips)
  }

  const { index, clip, goOn } = useClipTurn(playing)
  const film = useFilm({ clip, replay, onEnd: () => (clips ? goOn() : setPlaying(null)) })

  useEffect(() => {
    if (clip) {
      onClip(clip)
    }
  }, [clip, onClip])

  return { ...film, clip, index, isWhole: clip !== null && film.wholeOf !== null }
}
