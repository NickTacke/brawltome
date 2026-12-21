import { X } from 'lucide-react'
import { useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { widePage } from './BoardView'
import type { BoardFilter } from './board-tone'
import { shareFor } from './board-tone'
import { BestPlayers, Block, KoSplit, LegendFigures, RegionColumns } from './LegendDetail'
import type { RegionChoice } from './RegionSelect'
import { RegionSelect } from './RegionSelect'
import { StatsHeader } from './StatsHeader'
import type { LegendStats } from './stats-data'
import { legendByKey, percent, stats } from './stats-data'
import { squarify } from './treemap'
import { useWidthRem } from './use-width'

const wallHeightRem = 43
const fewestNamedShare = 0.0125

function LegendPanel({ legend, filter, onClose }: { legend: LegendStats; filter: BoardFilter; onClose: () => void }) {
  return (
    <aside className="w-[25rem] shrink-0 space-y-7">
      <div className="flex items-start justify-between">
        <h2 className="text-4xl font-bold tracking-tight text-strong">{legend.name}</h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="flex size-9 items-center justify-center text-soft hover:text-strong"
        >
          <X className="size-5" />
        </button>
      </div>
      <LegendFigures legend={legend} filter={filter} />
      <Block label="KOs">
        <KoSplit legend={legend} />
      </Block>
      <Block label="Pick rate by region">
        <RegionColumns legend={legend} />
      </Block>
      <Block label="Best rated">
        <BestPlayers legend={legend} count={3} />
      </Block>
    </aside>
  )
}

export function LegendsView() {
  const [region, setRegion] = useState<RegionChoice>('all')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  // tiles hold still while the wall is first measured, and glide once someone uses it
  const [isInUse, setIsInUse] = useState(false)
  const { ref, widthRem } = useWidthRem(94)
  const filter: BoardFilter = { metric: 'picks', region, band: null, player: null }
  const legends = [...stats.legends].sort((left, right) => shareFor(right, filter) - shareFor(left, filter))
  const boxes = squarify(
    legends.map((legend) => Math.max(shareFor(legend, filter), 0.002)),
    widthRem,
    wallHeightRem,
  )
  const selected = selectedKey === null ? undefined : legendByKey.get(selectedKey)

  const chooseRegion = (nextRegion: RegionChoice) => {
    setIsInUse(true)
    setRegion(nextRegion)
  }

  const toggleLegend = (key: string) => {
    setIsInUse(true)
    setSelectedKey(key === selectedKey ? null : key)
  }

  return (
    <div className={widePage}>
      <StatsHeader
        view="legends"
        note="Ranked picks, top 1,000 of each region, end of Season 42"
        filters={<RegionSelect region={region} onRegion={chooseRegion} />}
      />
      <div className="mt-6 flex gap-10">
        <div ref={ref} className="relative min-w-0 flex-1" style={{ height: `${wallHeightRem}rem` }}>
          {legends.map((legend, index) => {
            const box = boxes[index]
            const share = shareFor(legend, filter)

            if (!box) {
              return null
            }

            return (
              <button
                key={legend.key}
                type="button"
                title={`${legend.name} ${percent(share)}`}
                aria-label={`${legend.name}, ${percent(share)}`}
                aria-pressed={legend.key === selectedKey}
                onClick={() => toggleLegend(legend.key)}
                className={`absolute p-[0.125rem] hover:brightness-115 ${isInUse ? 'transition-[left,top,width,height] duration-300 ease-out motion-reduce:transition-none' : ''}`}
                style={{
                  left: `${box.left}rem`,
                  top: `${box.top}rem`,
                  width: `${box.width}rem`,
                  height: `${box.height}rem`,
                }}
              >
                <span
                  className={`relative block size-full overflow-hidden rounded-md ${legend.key === selectedKey ? 'ring-2 ring-strong' : ''}`}
                >
                  <img
                    src={legendAvatarUrl(legend.key)}
                    alt=""
                    className="size-full bg-raised object-cover object-[50%_20%]"
                  />
                  {share >= fewestNamedShare && (
                    <span className="numeric absolute bottom-1 left-1 rounded-sm bg-ink/85 px-1.5 py-0.5 text-sm font-bold text-strong">
                      {percent(share)}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>
        {selected && <LegendPanel legend={selected} filter={filter} onClose={() => setSelectedKey(null)} />}
      </div>
    </div>
  )
}
