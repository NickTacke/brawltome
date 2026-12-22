import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReadyMatch } from '../matches-model'
import { replayName, replayPatch } from './replay-name'
import { uploadLine } from './upload-line'

const foldedTo = 5

// uploads that became a match further down the list, each leading to it
export function ReadyLines({ ready }: { ready: ReadyMatch[] }) {
  const [isOpen, setIsOpen] = useState(false)
  const shown = isOpen ? ready : ready.slice(0, foldedTo)

  return (
    <>
      {shown.map(({ matchId, fileName }) => (
        <li key={matchId} className={uploadLine}>
          <Link
            to="/match/$id"
            params={{ id: matchId }}
            className="group flex h-full min-w-0 grow items-center justify-between gap-4"
          >
            <span className="flex min-w-0 items-baseline gap-2.5">
              <span className="truncate font-semibold text-strong">{replayName(fileName)}</span>
              <span className="numeric shrink-0 text-sm text-soft">{replayPatch(fileName)}</span>
            </span>
            <span className="shrink-0 text-text transition-colors group-hover:text-primary">Open match</span>
          </Link>
        </li>
      ))}
      {ready.length > foldedTo ? (
        <li>
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setIsOpen(!isOpen)}
            className="-mx-2 h-11 px-2 text-sm font-semibold text-soft transition-colors hover:text-strong"
          >
            {isOpen ? 'Fewer' : `${ready.length - foldedTo} more`}
          </button>
        </li>
      ) : null}
    </>
  )
}
