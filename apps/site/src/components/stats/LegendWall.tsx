import { useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { formatGrouped } from '../player/player-format'
import { regionOption } from '../regions'
import { SectionHead } from './SectionHead'
import type { LegendStats, RegionChoice } from './stats-data'
import { legendShare, legendsByShare, percent, pickRegion, stats } from './stats-data'
import { squarify } from './treemap'

const smallestShare = 0.002
const fewestNamedShare = 0.014

type WallProps = {
  region: RegionChoice
  selectedKey: string | null
  onSelect: (key: string) => void
  onHover: (legend: LegendStats | null) => void
}

// positions are percentages of the wall, so it needs no measuring
function Wall({ region, selectedKey, onSelect, onHover, width, height, className }: WallProps & WallShape) {
  const legends = legendsByShare(region)
  const boxes = squarify(
    legends.map((legend) => Math.max(legendShare(legend, region), smallestShare)),
    width,
    height,
  )

  return (
    <div
      className={`relative ${className}`}
      style={{ aspectRatio: `${width} / ${height}` }}
      onMouseLeave={() => onHover(null)}
    >
      {legends.map((legend, index) => {
        const box = boxes[index]
        const share = legendShare(legend, region)

        return box ? (
          <button
            key={legend.key}
            type="button"
            aria-label={`${legend.name}, ${percent(share)}`}
            aria-pressed={legend.key === selectedKey}
            onClick={() => onSelect(legend.key)}
            onMouseEnter={() => onHover(legend)}
            className="absolute p-px transition-[left,top,width,height] duration-300 ease-out hover:brightness-115 motion-reduce:transition-none"
            style={{
              left: `${(box.left / width) * 100}%`,
              top: `${(box.top / height) * 100}%`,
              width: `${(box.width / width) * 100}%`,
              height: `${(box.height / height) * 100}%`,
            }}
          >
            <span
              className={`relative block size-full overflow-hidden rounded-[0.25rem] ${legend.key === selectedKey ? 'ring-2 ring-strong' : ''}`}
            >
              <img
                src={legendAvatarUrl(legend.key)}
                alt=""
                className="size-full bg-raised object-cover object-[50%_20%]"
              />
              {share >= fewestNamedShare && (
                <span className="numeric absolute bottom-0 left-0 rounded-tr-[0.25rem] bg-ink/85 px-1.5 text-xs leading-5 font-bold text-strong">
                  {percent(share)}
                </span>
              )}
            </span>
          </button>
        ) : null
      })}
    </div>
  )
}

type WallShape = { width: number; height: number; className: string }

function picksNote(region: RegionChoice): string {
  const shown = pickRegion(region)
  const players = shown === 'all' ? stats.players : stats.regionPlayers[shown]
  const source = `${formatGrouped(players)} Platinum and Diamond players`

  return shown === region ? source : `Global, not enough ${regionOption(region)?.label} players yet`
}

type LegendWallProps = { region: RegionChoice; selectedKey: string | null; onSelect: (key: string) => void }

export function LegendWall({ region, selectedKey, onSelect }: LegendWallProps) {
  const [hovered, setHovered] = useState<LegendStats | null>(null)
  const shown = pickRegion(region)
  const wall = { region: shown, selectedKey, onSelect, onHover: setHovered }

  return (
    <section>
      <SectionHead title="Most picked">
        {hovered ? `${hovered.name}, ${percent(legendShare(hovered, shown))} of picks` : picksNote(region)}
      </SectionHead>
      <Wall {...wall} width={110} height={40} className="mt-3 max-sm:hidden" />
      <Wall {...wall} width={34} height={44} className="mt-3 sm:hidden" />
    </section>
  )
}
