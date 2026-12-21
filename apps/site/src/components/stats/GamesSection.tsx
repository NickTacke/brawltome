import { formatGrouped } from '../player/player-format'
import { gamesBars, medianGames, shareFromGames } from './games-played'
import { sum } from './ladder'
import { StatsSection } from './StatsSection'
import type { RegionChoice } from './stats-data'
import { playersByGames, regionsIn, stats } from './stats-data'

const manyGames = 100
const barsPerLabel = 6

function oneIn(share: number): string {
  return share > 0 ? `1 in ${Math.round(1 / share)}` : 'Nobody'
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="mt-1.5 text-sm text-soft">{label}</dt>
      <dd className="numeric text-3xl leading-none font-bold tracking-tight text-strong">{value}</dd>
    </div>
  )
}

function axisLabel(from: number, index: number): string {
  if (from === manyGames) {
    return `${from}+ games`
  }

  return index % barsPerLabel === 0 ? String(from) : ''
}

export function GamesSection({ region }: { region: RegionChoice }) {
  const players = playersByGames(region)
  const alsoIn2v2 = sum(regionsIn(region).map((key) => stats.alsoIn2v2[key]))
  const bars = gamesBars(players)
  const most = Math.max(...bars.map((bar) => bar.players), 1)

  return (
    <StatsSection id="games" title="Games played" note="Ranked 1v1 this season">
      <dl className="grid grid-cols-3 gap-4">
        <Fact value="Half" label={`have ${medianGames(players)}+ games`} />
        <Fact value={oneIn(shareFromGames(players, manyGames))} label={`have ${manyGames}+ games`} />
        <Fact value={oneIn(alsoIn2v2 / Math.max(sum(players), 1))} label="also play 2v2" />
      </dl>
      <div className="mt-6 flex items-end gap-0.5" aria-hidden="true">
        {bars.map(({ from, players: count }, index) => (
          <div key={from} className="min-w-0 flex-1" title={`${from}+ games: ${formatGrouped(count)} players`}>
            <div className="flex h-32 items-end">
              <div
                className="w-full rounded-t-[0.125rem] bg-primary/65"
                style={{ height: `${Math.max(1, (count / most) * 100)}%` }}
              />
            </div>
            <div
              className={`numeric mt-1.5 flex h-4 text-[0.6875rem] whitespace-nowrap text-soft ${from === manyGames ? 'justify-end' : ''}`}
            >
              {axisLabel(from, index)}
            </div>
          </div>
        ))}
      </div>
    </StatsSection>
  )
}
