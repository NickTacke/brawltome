import type { ChartMode } from './chart-lines'
import { modeNames } from './chart-lines'

type ModeChoicesProps = { modes: ChartMode[]; current: ChartMode; onChange: (mode: ChartMode) => void }

// the leaderboard's bracket control, a size down to fit beside the title
export function ModeChoices({ modes, current, onChange }: ModeChoicesProps) {
  if (modes.length < 2) {
    return null
  }

  return (
    <fieldset
      aria-label="Ranked mode"
      className="flex h-9 shrink-0 items-center gap-0.5 rounded-control border border-line p-[0.1875rem]"
    >
      {modes.map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={mode === current}
          onClick={() => onChange(mode)}
          className={`flex h-full items-center rounded-md px-3 text-sm font-semibold whitespace-nowrap transition-colors max-sm:px-2 ${mode === current ? 'bg-raised text-strong' : 'text-soft hover:text-strong'}`}
        >
          {modeNames[mode]}
        </button>
      ))}
    </fieldset>
  )
}
