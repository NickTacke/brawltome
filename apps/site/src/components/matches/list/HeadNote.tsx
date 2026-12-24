import type { ReactNode } from 'react'

// when a run of matches was, beside whose or which it is. it keeps its height while it is empty
export function HeadNote({ children }: { children: ReactNode }) {
  return <span className="numeric min-h-5 text-sm font-normal whitespace-nowrap text-soft">{children}</span>
}
