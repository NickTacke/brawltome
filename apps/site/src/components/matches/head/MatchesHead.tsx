import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import type { ListName, Queue } from '../matches-model'
import { queueNames } from '../matches-model'

const queues: Array<{ value: Queue | undefined; label: string }> = [
  { value: undefined, label: 'All' },
  { value: '1v1', label: queueNames['1v1'] },
  { value: '2v2', label: queueNames['2v2'] },
  { value: 'ffa', label: queueNames.ffa },
]

const listNames: Array<{ value: ListName; label: string }> = [
  { value: 'yours', label: 'Yours' },
  { value: 'everyone', label: 'Everyone' },
]

// the router marks a link current too, and unless it is exact a link that asks for less than the address counts
const exactly = { exact: true }

// the leaderboard's bracket control, so a queue is picked the same way on both pages
const choices = 'flex h-11 items-center gap-0.5 rounded-control border border-line p-1'

function choice(isCurrent: boolean): string {
  const tone = isCurrent ? 'bg-raised text-strong' : 'text-soft hover:text-strong'

  return `flex h-full items-center justify-center rounded-md px-3.5 text-sm font-semibold whitespace-nowrap transition-colors max-sm:flex-1 max-sm:px-2 ${tone}`
}

function WhoseChoices({ current }: Pick<MatchesHeadProps, 'current'>) {
  return (
    <nav aria-label="Whose matches" className={`${choices} max-sm:flex-1`}>
      {listNames.map(({ value, label }) => (
        <Link
          key={value}
          to="/matches"
          search={(search) => ({ ...search, list: value })}
          activeOptions={exactly}
          aria-current={value === current ? 'page' : undefined}
          className={choice(value === current)}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}

function QueueChoices({ queue }: Pick<MatchesHeadProps, 'queue'>) {
  return (
    <nav aria-label="Queue" className={`${choices} max-sm:flex-1`}>
      {queues.map(({ value, label }) => (
        <Link
          key={label}
          to="/matches"
          search={(search) => ({ ...search, queue: value })}
          activeOptions={exactly}
          aria-current={value === queue ? 'page' : undefined}
          className={choice(value === queue)}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}

type MatchesHeadProps = {
  action: ReactNode
  current: ListName
  // false leaves out the choice between two lists of which one is empty
  hasOwn: boolean
  queue: Queue | undefined
}

// the leaderboard's head: the title with the page's one action in its corner, and a bar of choices under it.
// a phone has its menu button in that corner, and the narrowest of them a line for each choice
export function MatchesHead({ action, current, hasOwn, queue }: MatchesHeadProps) {
  return (
    <header>
      <div className="flex items-center justify-between gap-x-3 max-md:pr-12">
        <h1 className="text-[min(1.875rem,7vw)] font-bold tracking-tight text-strong sm:text-5xl">Matches</h1>
        {action}
      </div>
      <div className="mt-6 mb-4 flex flex-wrap items-center gap-3 max-sm:mt-4 max-sm:gap-2">
        {hasOwn ? <WhoseChoices current={current} /> : null}
        <QueueChoices queue={queue} />
      </div>
    </header>
  )
}
