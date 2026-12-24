import type { ChartMode, LadderPartner } from './chart-lines'
import { partnerName } from './chart-lines'
import { ModeChoices } from './ModeChoices'

type HistoryControlsProps = {
  modes: ChartMode[]
  mode: ChartMode
  // whose rating the graph shows in 2v2
  team: LadderPartner | null
  onChange: (mode: ChartMode) => void
}

export function HistoryControls({ modes, mode, team, onChange }: HistoryControlsProps) {
  return (
    <div className="flex min-w-0 items-center gap-4">
      {team && <span className="truncate text-sm text-soft max-sm:hidden">Best team, with {partnerName(team)}</span>}
      <ModeChoices modes={modes} current={mode} onChange={onChange} />
    </div>
  )
}
