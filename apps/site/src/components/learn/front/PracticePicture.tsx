import { GameLoop } from '@brawltome/game-player'
import { Link } from '@tanstack/react-router'
import { startUrl } from '../game-files'
import type { Exercise } from '../practice/exercises'
import { triesText } from '../tries/tries'

type PracticePictureProps = {
  gameUrl: string
  exercise: Exercise
  tries: boolean[]
  // the first brings the game's files along, so a click on any of them has less to wait for
  isFirst: boolean
  onPlay: (id: string) => void
}

// the right try, over and over. a click opens the exercise and starts it
export function PracticePicture({ gameUrl, exercise, tries, isFirst, onPlay }: PracticePictureProps) {
  const { id, name, line } = exercise

  return (
    <Link to="/learn" search={{ do: id }} onClick={() => onPlay(id)} className="block min-w-0">
      <GameLoop
        gameUrl={gameUrl}
        exercise={id}
        isPreloaded={isFirst}
        onError={(error) => reportError(error)}
        className="block aspect-video w-full rounded-control bg-raised bg-cover"
        style={{ backgroundImage: `url(${startUrl(gameUrl, id)})` }}
      />
      <span className="mt-2 flex items-baseline justify-between gap-3">
        <span className="font-semibold text-strong">{name}</span>
        <span className="numeric text-sm text-soft">{triesText(tries)}</span>
      </span>
      <span className="block text-sm text-soft">{line}</span>
    </Link>
  )
}
