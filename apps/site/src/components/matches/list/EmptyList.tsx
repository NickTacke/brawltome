import { Link } from '@tanstack/react-router'
import type { ListFilter } from '../matches-model'
import { queueNames } from '../matches-model'

function emptyText({ queue, q }: ListFilter): string {
  if (q) {
    return 'No matches found.'
  }

  return queue ? `No ${queueNames[queue]} matches yet.` : 'No matches yet.'
}

type EmptyListProps = {
  filter: ListFilter
  // everyone's list has some for the same queue and search
  hasEveryones: boolean
}

export function EmptyList({ filter, hasEveryones }: EmptyListProps) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-4 border-t border-line/60 py-10 text-soft">
      {emptyText(filter)}
      {hasEveryones ? (
        <Link
          to="/matches"
          search={(search) => ({ ...search, list: 'everyone' })}
          className="font-semibold text-strong hover:underline"
        >
          Everyone’s {filter.queue ? queueNames[filter.queue] : 'matches'}
        </Link>
      ) : null}
    </p>
  )
}
