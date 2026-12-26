import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { startUrl } from '../game-files'
import { LabelledChoices } from '../LabelledChoices'
import { PicturePage } from '../PicturePage'
import type { SpeedChoice } from '../play-choices'
import { speedOptions } from '../play-choices'
import { SitePlayer } from '../SitePlayer'
import { TenTries } from '../tries/TenTries'
import { pageTries, triesOf } from '../tries/tries'
import { useTries } from '../tries/use-tries'
import type { Exercise } from './exercises'
import { exerciseAfter } from './exercises'

type ExercisePageProps = { gameUrl: string; exercise: Exercise; startsPlaying: boolean }

export function ExercisePage({ gameUrl, exercise, startsPlaying }: ExercisePageProps) {
  const [speed, setSpeed] = useState<SpeedChoice>('1')
  const [picked, setPicked] = useState<string>()
  // the next exercise has its own
  const they = exercise.they.find(({ value }) => value === picked)?.value ?? exercise.they[0].value
  const tries = useTries()
  const next = exerciseAfter(exercise)

  return (
    <PicturePage crumb={<span>Practice</span>} title={exercise.name} line={exercise.line}>
      <SitePlayer
        gameUrl={gameUrl}
        exercise={they}
        poster={startUrl(gameUrl, exercise.id)}
        startsPlaying={startsPlaying && picked === undefined}
        speed={Number(speed)}
        onVerdict={({ kind }) => pageTries.add(exercise.id, kind === 'landed')}
        aside={<TenTries tries={triesOf(tries, exercise.id)} />}
      >
        {/* inside the player, where a click keeps the game going */}
        <div className="mt-2 flex flex-wrap items-center gap-x-10 gap-y-1 border-t border-line/60 pt-2 text-sm">
          <div className="pointer-coarse:hidden">
            <LabelledChoices label="They" value={they} options={exercise.they} onChange={setPicked} />
          </div>
          <div className="pointer-coarse:hidden">
            <LabelledChoices label="Speed" value={speed} options={speedOptions} onChange={setSpeed} />
          </div>
          <p className="ml-auto flex h-9 items-center gap-2 pointer-coarse:ml-0">
            <span className="text-soft">Next:</span>
            <Link to="/learn" search={{ do: next.id }} className="font-semibold text-strong hover:underline">
              {next.name}
            </Link>
          </p>
        </div>
      </SitePlayer>
    </PicturePage>
  )
}
