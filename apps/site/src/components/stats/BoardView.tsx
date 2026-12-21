import { useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import type { BoardFilter } from './board-tone'
import { LegendDetail, LegendFigures } from './LegendDetail'
import { PlayerFinder, StatsControls, StatsHeading } from './StatsControls'
import { EloSection, RegionSection, WeaponSection, WinSection } from './StatsSections'
import { legendByKey, stats } from './stats-data'
import type { BoardFocus } from './WeaponBoard'
import { WeaponBoard } from './WeaponBoard'

export const widePage = 'xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2'

const startFilter: BoardFilter = { metric: 'picks', region: 'all', band: null, player: null }

export function BoardView() {
  const [filter, setFilter] = useState(startFilter)
  const [focus, setFocus] = useState<BoardFocus>(null)
  const [selectedKey, setSelectedKey] = useState(stats.legends[0]?.key ?? '')
  const shownKey = focus?.kind === 'legend' ? focus.key : selectedKey
  const legend = legendByKey.get(shownKey)

  function selectFromBelow(key: string) {
    setSelectedKey(key)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (!legend) {
    return null
  }

  return (
    <div className={widePage}>
      <div className="relative">
        <WeaponBoard
          filter={filter}
          focus={focus}
          selectedKey={selectedKey}
          onFocus={setFocus}
          onSelect={setSelectedKey}
        />
        <div className="absolute top-0 right-0 left-[27rem] flex items-start justify-between">
          <StatsHeading>
            <div className="mt-2">
              <StatsControls filter={filter} onFilter={setFilter} />
            </div>
          </StatsHeading>
          <PlayerFinder filter={filter} onFilter={setFilter} />
        </div>
        <div className="pointer-events-none absolute top-[10rem] right-0 left-[44rem] flex items-end gap-6">
          <img src={legendAvatarUrl(legend.key)} alt="" className="size-[13.5rem] rounded-xl bg-raised object-cover" />
          <div className="pb-1">
            <h2 className="text-5xl font-bold tracking-tight text-strong">{legend.name}</h2>
            <div className="mt-6">
              <LegendFigures legend={legend} filter={filter} />
            </div>
          </div>
        </div>
        <div className="absolute top-[25.5rem] right-0 w-[31.5rem]">
          <LegendDetail legend={legend} onSelect={setSelectedKey} />
        </div>
      </div>
      <div className="mt-20 space-y-16">
        <WinSection onSelect={selectFromBelow} />
        <RegionSection onSelect={selectFromBelow} />
        <EloSection onSelect={selectFromBelow} />
        <WeaponSection />
      </div>
    </div>
  )
}
