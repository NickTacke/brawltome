import type { ReactNode } from 'react'

type StatsSectionProps = { id: string; title: string; side: ReactNode; children: ReactNode }

// every section reads the same way: the answer and its controls on the left, the picture on the right
export function StatsSection({ id, title, side, children }: StatsSectionProps) {
  return (
    <section
      aria-labelledby={id}
      className="grid gap-x-14 gap-y-5 border-t border-line/60 py-8 xl:grid-cols-[17rem_minmax(0,1fr)]"
    >
      <div className="min-w-0 self-start xl:sticky xl:top-8">
        <h2 id={id} className="text-xl font-bold text-strong">
          {title}
        </h2>
        {side}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

export function Headline({ children, note }: { children: ReactNode; note: ReactNode }) {
  return (
    <div className="mt-3">
      <div className="numeric text-[2.75rem] leading-none font-bold tracking-tight text-strong">{children}</div>
      <div className="mt-2 text-sm text-soft">{note}</div>
    </div>
  )
}

type ChoicesProps<Value extends string> = {
  label: string
  value: Value
  options: ReadonlyArray<{ value: Value; label: string }>
  onChange: (value: Value) => void
}

export function Choices<Value extends string>({ label, value, options, onChange }: ChoicesProps<Value>) {
  return (
    <fieldset aria-label={label} className="mt-3 flex w-fit rounded-control border border-line p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`h-7 rounded-[0.3125rem] px-2.5 text-[0.8125rem] font-semibold whitespace-nowrap transition-colors ${option.value === value ? 'bg-white/[0.1] text-strong' : 'text-soft hover:text-strong'}`}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  )
}
