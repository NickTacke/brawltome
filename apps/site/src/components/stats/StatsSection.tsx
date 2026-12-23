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
  options: ReadonlyArray<{ value: Value; label: string }>
  onChange: (value: Value) => void
  // the one something elsewhere on the page would change to
  hinted?: Value | undefined
}

// marked by colour alone, like the leaderboard's tabs
export function Choices<Value extends string>({ label, value, options, onChange, hinted }: ChoicesProps<Value>) {
  function toneOf(option: Value): string {
    if (option === value) {
      return 'text-strong'
    }

    return option === hinted ? 'text-text' : 'text-soft hover:text-text'
  }

  return (
    <fieldset aria-label={label} className="flex gap-5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`-mx-2 h-9 px-2 text-sm font-semibold whitespace-nowrap transition-colors ${toneOf(option.value)}`}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  )
}
