import type { ReactNode } from 'react'

type StatsSectionProps = { id: string; title: string; note?: string; controls?: ReactNode; children: ReactNode }

export function StatsSection({ id, title, note, controls, children }: StatsSectionProps) {
  return (
    <section aria-labelledby={id} className="border-t border-line/60 py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 id={id} className="text-xl font-bold text-strong">
            {title}
          </h2>
          {note && <p className="numeric text-sm text-soft">{note}</p>}
        </div>
        {controls && <div className="flex flex-wrap items-center gap-x-8 gap-y-2">{controls}</div>}
      </div>
      {children}
    </section>
  )
}

type ChoicesProps<Value extends string> = {
  label: string
  value: Value
  // one that is disabled stays in its place, for a row that is the same everywhere
  options: ReadonlyArray<{ value: Value; label: string; isDisabled?: boolean }>
  onChange: (value: Value) => void
}

// marked by colour alone, like the leaderboard's tabs
export function Choices<Value extends string>({ label, value, options, onChange }: ChoicesProps<Value>) {
  return (
    <fieldset aria-label={label} className="flex gap-5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          disabled={option.isDisabled}
          onClick={() => onChange(option.value)}
          className={`-mx-2 h-9 px-2 text-sm font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-40 ${option.value === value ? 'text-strong' : 'text-soft hover:text-text'}`}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  )
}
