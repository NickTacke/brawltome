import { FilterSelect } from '../../FilterSelect'
import { formatGrouped } from '../player-format'
import type { ChartLine } from './chart-lines'

type SeasonSelectProps = { lines: ChartLine[]; selectedId: string; onSelect: (id: string) => void }

// a phone has no room for the list beside the graph
export function SeasonSelect({ lines, selectedId, onSelect }: SeasonSelectProps) {
  return (
    <div className="hidden @max-[36rem]:block">
      <FilterSelect
        label="Season"
        isLabelHidden
        value={selectedId}
        options={lines.map(({ id, title, totals }) => ({
          value: id,
          label: `${title} · Peak ${formatGrouped(totals.peak)}`,
        }))}
        onChange={onSelect}
      />
    </div>
  )
}
