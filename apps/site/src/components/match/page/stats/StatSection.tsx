import type { ReactNode } from 'react'
import { pageSides } from './page-sides'

type StatSectionProps = {
  id: string
  title: string
  // a choice about the whole section, at the far end of its title
  aside?: ReactNode
  children: ReactNode
}

// one question about the match, with its answer drawn under it. the way back from the replay calls it by its title
export function StatSection({ id, title, aside, children }: StatSectionProps) {
  return (
    <section
      aria-labelledby={id}
      data-title={title}
      className={`border-t border-line/50 pt-8 pb-9 max-lg:pt-6 max-lg:pb-7 ${pageSides}`}
    >
      <div className="mb-5 flex h-9 items-center justify-between gap-4 max-lg:mb-4">
        <h2 id={id} className="text-2xl font-bold tracking-tight text-strong">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}
