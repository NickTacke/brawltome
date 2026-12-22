import type { ReactNode } from 'react'
import { pageSides } from './page-sides'

type StatSectionProps = {
  id: string
  title: string
  // what the marks below mean, at the other end of the title's line
  side?: ReactNode
  children: ReactNode
}

// one question about the match, with its answer drawn under it
export function StatSection({ id, title, side, children }: StatSectionProps) {
  return (
    <section
      aria-labelledby={id}
      data-title={title}
      className={`border-t border-line/50 pt-10 pb-13 max-lg:pt-8 max-lg:pb-10 ${pageSides}`}
    >
      <div className="mb-6 flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 id={id} className="text-2xl font-bold tracking-tight text-strong">
          {title}
        </h2>
        {side}
      </div>
      {children}
    </section>
  )
}
