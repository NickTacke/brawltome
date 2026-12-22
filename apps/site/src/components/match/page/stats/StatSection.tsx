import type { ReactNode } from 'react'
import { pageSides } from './page-sides'

type StatSectionProps = {
  id: string
  title: string
  // what the way back to it calls it, when the title is long
  shortTitle?: string
  // what opens the rest of it, on the title's line
  action?: ReactNode
  children: ReactNode
}

export const sectionRoom = `border-t border-line/50 pt-8 pb-9 max-lg:pt-6 max-lg:pb-7 ${pageSides}`

// one question about the match, with its answer drawn under it
export function StatSection({ id, title, shortTitle = title, action, children }: StatSectionProps) {
  return (
    <section aria-labelledby={id} data-title={shortTitle} className={sectionRoom}>
      <div className="mb-5 flex h-9 items-center justify-between gap-6 max-lg:mb-4">
        <h2 id={id} className="text-2xl font-bold tracking-tight text-strong">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}
