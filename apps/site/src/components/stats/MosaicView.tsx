import { useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { widePage } from './BoardView'
import type { BoardFilter } from './board-tone'
import { shareFor } from './board-tone'
import { LegendDetail, LegendFigures } from './LegendDetail'
import { PlayerFinder, StatsControls, StatsHeading } from './StatsControls'
import { legendByKey, percent, stats } from './stats-data'
import { squarify } from './treemap'

const wallWidthRem = 66
const wallHeightRem = 54.5

export function MosaicView() {
  const [filter, setFilter] = useState<BoardFilter>({ metric: 'picks', region: 'all', band: null, player: null })
  const [selectedKey, setSelectedKey] = useState(stats.legends[0]?.key ?? '')
  const legend = legendByKey.get(selectedKey)
  const legends = [...stats.legends].sort((left, right) => shareFor(right, filter) - shareFor(left, filter))
  const boxes = squarify(
    legends.map((entry) => Math.max(shareFor(entry, filter), 0.002)),
    wallWidthRem,
    wallHeightRem,
  )

  return (
    <div className={`${widePage} flex gap-10`}>
      <div className="relative shrink-0" style={{ width: `${wallWidthRem}rem`, height: `${wallHeightRem}rem` }}>
        {legends.map((entry, index) => {
          const box = boxes[index]

          if (!box) {
            return null
          }

          const isMuted = filter.player !== null && !filter.player.legends[entry.key]

          return (
            <button
              key={entry.key}
              type="button"
              aria-label={entry.name}
              aria-pressed={entry.key === selectedKey}
              onClick={() => setSelectedKey(entry.key)}
              className={`absolute p-[0.125rem] transition-[left,top,width,height,opacity] duration-500 ease-out hover:brightness-110 motion-reduce:transition-none ${isMuted ? 'opacity-20' : ''}`}
              style={{
                left: `${box.left}rem`,
                top: `${box.top}rem`,
                width: `${box.width}rem`,
                height: `${box.height}rem`,
              }}
            >
              <span
                className={`relative block size-full overflow-hidden rounded-md ${entry.key === selectedKey ? 'ring-2 ring-strong' : ''}`}
              >
                <img
                  src={legendAvatarUrl(entry.key)}
                  alt=""
                  className="size-full bg-raised object-cover object-[50%_20%]"
                />
                <span className="numeric absolute bottom-1 left-1 rounded-sm whitespace-nowrap bg-ink/85 px-1.5 py-0.5 text-xs font-bold text-strong">
                  {box.width > entry.name.length * 0.5 + 3.4 && <span className="mr-1.5">{entry.name}</span>}
                  {percent(shareFor(entry, filter))}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      {legend && (
        <div className="min-w-0 flex-1 space-y-6">
          <StatsHeading>
            <div className="mt-2">
              <StatsControls filter={filter} onFilter={setFilter} hasMetric={false} />
            </div>
          </StatsHeading>
          <PlayerFinder filter={filter} onFilter={setFilter} />
          <h2 className="pt-2 text-4xl font-bold tracking-tight text-strong">{legend.name}</h2>
          <LegendFigures legend={legend} filter={filter} />
          <LegendDetail legend={legend} onSelect={setSelectedKey} />
        </div>
      )}
    </div>
  )
}
