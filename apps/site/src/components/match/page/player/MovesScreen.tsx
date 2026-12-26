import type { Clip } from '../clips/clip'
import { MatchLine } from '../film/MatchLine'
import { ScreenButton, ScreenPicture, useScreen } from '../film/Screen'
import type { PointedFilm } from '../film/use-pointed-film'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'

type MovesScreenProps = {
  // what it shows before anything is pointed at: the best string
  rest: Clip
  // the clips of the move or string that is pointed at, which the film plays in turn; null at rest
  pointed: Clip[] | null
  film: PointedFilm
  story: MatchStory
  replay: MatchReplay
}

// the one large picture of the moves and strings, with a place of its own beside them. it plays the move or string
// that is pointed at, every time it landed, and stands still on the last one after
export function MovesScreen({ rest, pointed, film, story, replay }: MovesScreenProps) {
  const screen = useScreen(film, pointed, rest, replay)

  return (
    <ScreenButton screen={screen} place="screen" set={screen.clips} className="w-full">
      <ScreenPicture screen={screen} label="The best string" className="aspect-video w-full" />
      <MatchLine clips={screen.clips} on={screen.on} durationMs={story.durationMs} />
    </ScreenButton>
  )
}
