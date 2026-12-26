import { WipBadge } from '../../page-stage'
import { wideRankingPageStyle } from '../../rankings-layout'
import type { Codex } from '../codex/codex'
import type { CodexSearch } from '../codex/codex-choice'
import { exercises } from '../practice/exercises'
import { triesOf } from '../tries/tries'
import { useTries } from '../tries/use-tries'
import { CodexSection } from './CodexSection'
import { FirstStep } from './FirstStep'
import { PracticePicture } from './PracticePicture'

type LearnFrontProps = {
  gameUrl: string
  codex: Codex
  search: CodexSearch
  onFilter: (search: CodexSearch) => void
  onPlay: (id: string) => void
}

export function LearnFront({ gameUrl, codex, search, onFilter, onPlay }: LearnFrontProps) {
  const tries = useTries()

  return (
    <div className={wideRankingPageStyle}>
      <div className="flex items-center gap-2.5 pr-11 sm:gap-4 md:pr-0">
        <h1 className="text-3xl font-bold tracking-tight text-strong sm:text-5xl">Learn</h1>
        <WipBadge />
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-x-10 gap-y-1">
        <p className="text-soft">
          <span className="pointer-coarse:hidden">Practise it in the real game, right here.</span>
          <span className="hidden pointer-coarse:inline">The real game, to watch. On a computer you play it.</span>
        </p>
        <FirstStep codex={codex} onPlay={onPlay} />
      </div>
      <section aria-labelledby="practice" className="mt-4">
        <h2 id="practice" className="mb-2.5 text-xl font-bold text-strong">
          Practice
        </h2>
        <div className="grid gap-x-6 gap-y-6 md:grid-cols-3">
          {exercises.map((exercise, index) => (
            <PracticePicture
              key={exercise.id}
              gameUrl={gameUrl}
              exercise={exercise}
              tries={triesOf(tries, exercise.id)}
              isFirst={index === 0}
              onPlay={onPlay}
            />
          ))}
        </div>
      </section>
      <CodexSection gameUrl={gameUrl} codex={codex} search={search} onFilter={onFilter} />
    </div>
  )
}
