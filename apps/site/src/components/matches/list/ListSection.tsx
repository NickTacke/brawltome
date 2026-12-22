import type { ReactNode } from 'react'
import { headGrid } from './line-grid'
import type { SessionRecord } from './sessions'

// the colours the scores under it have, so it reads as their sum
function RecordFigure({ wins, losses }: SessionRecord) {
  return (
    <p className="flex shrink-0 justify-center gap-2 numeric text-lg font-bold whitespace-nowrap">
      <span className="text-record-win">{`${wins}W`}</span>
      <span className="text-record-loss">{`${losses}L`}</span>
    </p>
  )
}

type ListSectionProps = {
  id: string
  title: ReactNode
  // missing while a match behind Show more may still change it
  record: SessionRecord | null
  children: ReactNode
}

// a run of matches under whose or when it is, with its record over the scores
export function ListSection({ id, title, record, children }: ListSectionProps) {
  return (
    <section aria-labelledby={id} className="border-t border-line/60 py-8">
      <div className={`mb-4 min-h-10 ${headGrid}`}>
        <h2 id={id} className="min-w-0 text-xl font-bold text-strong">
          {title}
        </h2>
        {record ? <RecordFigure {...record} /> : null}
      </div>
      {children}
    </section>
  )
}
