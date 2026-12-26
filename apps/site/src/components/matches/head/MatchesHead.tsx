import { Link, useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import type { ListFilter, Queue, ViewName } from '../matches-model'
import { queueNames } from '../matches-model'
import { MatchSearch } from '../search/MatchSearch'

const queues: Array<{ value: Queue | undefined; label: string }> = [
  { value: undefined, label: 'All' },
  { value: '1v1', label: queueNames['1v1'] },
  { value: '2v2', label: queueNames['2v2'] },
  { value: 'ffa', label: queueNames.ffa },
]

const viewNames: Record<ViewName, string> = { yours: 'Yours', everyone: 'Everyone', older: 'Older replays' }

// the router marks a link current too, and unless it is exact a link that asks for less than the address counts
const exactly = { exact: true }

// the leaderboard's bracket control, so a queue is picked the same way on both pages
const choices = 'flex h-11 items-center gap-0.5 rounded-control border border-line p-1'

function choice(isCurrent: boolean): string {
  const tone = isCurrent ? 'bg-raised text-strong' : 'text-soft hover:text-strong'

  return `flex h-full items-center justify-center rounded-md px-3.5 text-sm font-semibold whitespace-nowrap transition-colors max-sm:flex-1 max-sm:px-2 ${tone}`
}

function WhoseChoices({ views, current }: Pick<MatchesHeadProps, 'views' | 'current'>) {
  return (
    <nav aria-label="Whose matches" className={`${choices} max-sm:w-full`}>
      {views.map((view) => (
        <Link
          key={view}
          to="/matches"
          search={(search) => ({ ...search, list: view })}
          activeOptions={exactly}
          aria-current={view === current ? 'page' : undefined}
          className={choice(view === current)}
        >
          {viewNames[view]}
        </Link>
      ))}
    </nav>
  )
}

function QueueChoices({ queue }: Pick<ListFilter, 'queue'>) {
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

// everyone's list leaves unranked out until this is on
function UnrankedSwitch({ unranked }: Pick<ListFilter, 'unranked'>) {
  const navigate = useNavigate()
  const isOn = unranked !== undefined
  const look = isOn ? 'border-transparent bg-raised text-strong' : 'border-line text-soft hover:text-strong'

  function toggle() {
    void navigate({ to: '/matches', search: (search) => ({ ...search, unranked: isOn ? undefined : 'shown' }) })
  }

  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={toggle}
      className={`h-11 rounded-control border px-3.5 text-sm font-semibold transition-colors ${look}`}
    >
      Unranked
    </button>
  )
}

type MatchesHeadProps = {
  action: ReactNode
  // the lists to choose from. a single one is no choice, and isn't offered
  views: ViewName[]
  current: ViewName
  // what the list was narrowed to
  filter: ListFilter
}

// the leaderboard's head: the title with the page's one action in its corner, and a bar of choices under it.
// a phone has its menu button in that corner, and the narrowest of them a line for each choice. below a desktop
// the search takes a row of its own above the choices
export function MatchesHead({ action, views, current, filter }: MatchesHeadProps) {
  // free for all is never ranked, so its list has the unranked ones anyway
  const hasSwitch = current === 'everyone' && filter.queue !== 'ffa'

  return (
    <header>
      <div className="flex items-center justify-between gap-x-3 max-md:pr-12">
        <h1 className="text-[min(1.875rem,7vw)] font-bold tracking-tight text-strong sm:text-5xl">Matches</h1>
        {action}
      </div>
      <div className="mt-6 mb-4 flex flex-wrap items-center gap-3 max-sm:mt-4 max-sm:gap-2">
        <div className="max-xl:w-full xl:order-3 xl:ml-auto">
          <MatchSearch shown={filter.q} />
        </div>
        {views.length > 1 ? <WhoseChoices views={views} current={current} /> : null}
        <QueueChoices queue={filter.queue} />
        {hasSwitch ? <UnrankedSwitch unranked={filter.unranked} /> : null}
      </div>
    </header>
  )
}
