import type { ReactNode } from 'react'

export function SectionHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-7 flex-wrap items-baseline justify-between gap-x-4">
      <h2 className="text-xl font-bold text-strong">{title}</h2>
      <span className="numeric text-[0.8125rem] text-soft">{children}</span>
    </div>
  )
}
