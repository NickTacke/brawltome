import type { ReactNode } from 'react'
import { useState } from 'react'
import { FilterSelect } from '../FilterSelect'
import { regionOptions } from '../regions'
import type { BoardFilter, Metric } from './board-tone'
import { stats } from './stats-data'

const metricOptions = [
  { value: 'picks', label: 'Pick rate' },
  { value: 'wins', label: 'Win rate vs usual' },
] as const

const bandOptions = [
  { value: 'all', label: 'Any Elo' },
  { value: '0', label: 'Below 2000' },
  { value: '1', label: '2000 to 2199' },
  { value: '2', label: '2200 to 2399' },
  { value: '3', label: '2400+' },
] as const

type ControlsProps = { filter: BoardFilter; onFilter: (filter: BoardFilter) => void; hasMetric?: boolean }

// region and elo are never combined, a region has too few players in one elo band
export function StatsControls({ filter, onFilter, hasMetric = true }: ControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-6">
      {hasMetric && (
        <FilterSelect
          label="Show"
          isLabelHidden
          value={filter.metric}
          options={metricOptions}
          onChange={(metric: Metric) => onFilter({ metric, region: 'all', band: null, player: null })}
        />
      )}
      <FilterSelect
        label="Region"
        isLabelHidden
        value={filter.region}
        options={regionOptions as never}
        onChange={(region: BoardFilter['region']) => onFilter({ metric: 'picks', region, band: null, player: null })}
      />
      <FilterSelect
        label="Elo"
        isLabelHidden
        value={filter.band === null ? 'all' : (String(filter.band) as '0')}
        options={bandOptions}
        onChange={(band) =>
          onFilter({
            metric: 'picks',
            region: 'all',
            band: band === 'all' ? null : (Number(band) as BoardFilter['band']),
            player: null,
          })
        }
      />
    </div>
  )
}

export function PlayerFinder({ filter, onFilter }: Omit<ControlsProps, 'hasMetric'>) {
  const [text, setText] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const wanted = text.trim().toLowerCase()
  const matches = wanted
    ? stats.samplePlayers.filter(({ name }) => name.toLowerCase().includes(wanted)).slice(0, 5)
    : []

  function clear() {
    setText('')
    onFilter({ ...filter, player: null })
  }

  return (
    <div className="relative w-72">
      <input
        value={text}
        placeholder="Find your legends…"
        aria-label="Find your legends"
        onChange={(event) => {
          setText(event.target.value)
          setIsOpen(true)
        }}
        className="h-9 w-full rounded-control border border-line bg-transparent px-3 text-sm text-strong placeholder:text-soft"
      />
      {filter.player && (
        <button
          type="button"
          onClick={clear}
          className="absolute top-0 right-3 h-9 text-sm font-semibold text-soft hover:text-strong"
        >
          Clear
        </button>
      )}
      {isOpen && matches.length > 0 && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 rounded-control border border-line bg-ink p-1 shadow-xl">
          {matches.map((player) => (
            <button
              key={player.brawlhallaId}
              type="button"
              onClick={() => {
                setText(player.name)
                setIsOpen(false)
                onFilter({ metric: 'picks', region: 'all', band: null, player })
              }}
              className="flex w-full justify-between rounded-sm px-2 py-1.5 text-sm font-medium text-text hover:bg-white/[0.06]"
            >
              {player.name}
              <span className="numeric text-soft">{player.rating}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function StatsHeading({ children }: { children?: ReactNode }) {
  return (
    <div>
      <h1 className="text-4xl font-bold tracking-tight text-strong">Season {stats.season} meta</h1>
      <p className="mt-2 text-sm text-soft">
        Ranked 1v1, {stats.players.toLocaleString('en-GB')} players from each region’s top 1,000
      </p>
      {children}
    </div>
  )
}
