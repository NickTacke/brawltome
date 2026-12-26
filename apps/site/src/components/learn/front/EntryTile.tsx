import { Link } from '@tanstack/react-router'
import type { CodexEntry } from '../codex/codex'
import { canBeDodged, entryName } from '../codex/codex'
import { playersLine, proofLine } from '../codex/codex-lines'
import { TrueBar } from '../codex/TrueBar'
import { stillUrl } from '../game-files'
import { InputChips } from '../InputChips'
import type { LearnSearch } from '../learn-search'

type EntryTileProps = {
  gameUrl: string
  entry: CodexEntry
  // not true at the damage that was picked
  isDimmed: boolean
}

const searchOf = ({ id, isPlayable }: CodexEntry): LearnSearch => (isPlayable ? { combo: id } : { entry: id })

export function EntryTile({ gameUrl, entry, isDimmed }: EntryTileProps) {
  return (
    <Link
      to="/learn"
      search={searchOf(entry)}
      aria-label={`${entry.weapon} ${entryName(entry)}, ${proofLine(entry)}`}
      data-entry={entry.id}
      data-dimmed={isDimmed}
      className={`block transition-opacity ${isDimmed ? 'opacity-30' : ''}`}
    >
      <img
        src={stillUrl(gameUrl, entry.id)}
        alt=""
        className="mb-2 aspect-[2/1] w-full rounded-md bg-raised object-cover"
      />
      <span className="flex items-center gap-x-2.5 gap-y-1 max-sm:flex-col max-sm:items-start">
        <span className="text-2xl leading-7 font-bold tracking-tight text-strong tabular-nums">{entry.damage}</span>
        <InputChips inputs={entry.inputs} />
      </span>
      <span className="numeric mt-1.5 flex flex-wrap items-center gap-x-3 text-sm text-soft">
        <span className={canBeDodged(entry) ? 'text-record-loss' : ''}>{proofLine(entry)}</span>
        <TrueBar trueAt={entry.trueAt} />
        <span className="ml-auto">{playersLine(entry)}</span>
      </span>
    </Link>
  )
}
