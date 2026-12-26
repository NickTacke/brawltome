import { useState } from 'react'
import type { LearnPageData } from '../../server/load-learn'
import type { CodexSearch } from './codex/codex-choice'
import { ComboPage } from './entry/ComboPage'
import { MomentPage } from './entry/MomentPage'
import { LearnFront } from './front/LearnFront'
import type { LearnSearch } from './learn-search'
import { ExercisePage } from './practice/ExercisePage'
import { exerciseOf } from './practice/exercises'

type LearnPageProps = LearnPageData & { search: LearnSearch; onFilter: (search: CodexSearch) => void }

// one of its four screens. an address that asks for something that isn't there gets the front
export function LearnPage({ gameUrl, codex, search, onFilter }: LearnPageProps) {
  // the exercise whose picture was clicked, which starts with that same click
  const [clicked, setClicked] = useState<string | null>(null)
  const exercise = exerciseOf(search.do)
  const isAtExercise = exercise !== undefined
  const [wasAtExercise, setWasAtExercise] = useState(isAtExercise)

  // coming back to it later only shows it
  if (wasAtExercise !== isAtExercise) {
    setWasAtExercise(isAtExercise)

    if (!isAtExercise) {
      setClicked(null)
    }
  }

  if (exercise) {
    return <ExercisePage gameUrl={gameUrl} exercise={exercise} startsPlaying={clicked === exercise.id} />
  }

  const combo = codex.entries.find(({ id, isPlayable }) => isPlayable && id === search.combo)

  if (combo) {
    return <ComboPage gameUrl={gameUrl} entry={combo} matches={codex.matches} />
  }

  const watched = codex.entries.find(({ id, isPlayable }) => !isPlayable && id === search.entry)

  if (watched) {
    // another one starts from nothing
    return <MomentPage key={watched.id} gameUrl={gameUrl} entry={watched} matches={codex.matches} />
  }

  return <LearnFront gameUrl={gameUrl} codex={codex} search={search} onFilter={onFilter} onPlay={setClicked} />
}
