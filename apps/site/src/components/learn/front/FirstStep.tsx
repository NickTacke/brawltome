import { Link } from '@tanstack/react-router'
import type { Codex } from '../codex/codex'
import { entryName } from '../codex/codex'
import type { LearnSearch } from '../learn-search'
import { exerciseOf, exercises } from '../practice/exercises'
import { triesOf, triesText } from '../tries/tries'
import { useTries } from '../tries/use-tries'

type Played = { name: string; search: LearnSearch }

function playedOf(codex: Codex, id: string | null): Played | null {
  const exercise = exerciseOf(id ?? undefined)

  if (exercise) {
    return { name: exercise.name, search: { do: exercise.id } }
  }

  const entry = codex.entries.find((one) => one.id === id)

  return entry ? { name: `${entry.weapon} ${entryName(entry)}`, search: { combo: entry.id } } : null
}

const linkStyle = 'font-semibold text-strong hover:underline'

// where to begin, and later what was played last. nothing to play on a phone
export function FirstStep({ codex, onPlay }: { codex: Codex; onPlay: (id: string) => void }) {
  const tries = useTries()
  const last = playedOf(codex, tries.last)
  const [first] = exercises

  if (!last) {
    return (
      <p className="text-soft pointer-coarse:hidden">
        New? Start with{' '}
        <Link to="/learn" search={{ do: first.id }} onClick={() => onPlay(first.id)} className={linkStyle}>
          {first.name}
        </Link>
        .
      </p>
    )
  }

  return (
    <p className="numeric text-soft pointer-coarse:hidden">
      Last time:{' '}
      <Link to="/learn" search={last.search} className={linkStyle}>
        {last.name}
      </Link>
      , {triesText(triesOf(tries, tries.last ?? ''))}.
    </p>
  )
}
