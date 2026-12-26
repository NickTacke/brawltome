import type { ChartMode, LadderPartner } from './chart-lines'
import { modeNames, partnerName } from './chart-lines'
import { ModeChoices } from './ModeChoices'

type HistoryControlsProps = {
  modes: ChartMode[]
  mode: ChartMode
  // whose rating the graph shows in 2v2
  team: LadderPartner | null
  onChange: (mode: ChartMode) => void
}

export function HistoryControls({ modes, mode, team, onChange }: HistoryControlsProps) {
  // without a switch nothing else says that the graph isn't 1v1
  const isOnlyMode = modes.length === 1 && mode !== '1v1'

  return (
    <div className="flex min-w-0 items-center gap-4">
      {team && <span className="truncate text-sm text-soft max-sm:hidden">With {partnerName(team)}</span>}
      {isOnlyMode && <span className={`text-sm text-soft ${team ? 'sm:hidden' : ''}`}>{modeNames[mode]}</span>}
      <ModeChoices label="Ranked mode" modes={modes} current={mode} onChange={onChange} />
    </div>
  )
}
