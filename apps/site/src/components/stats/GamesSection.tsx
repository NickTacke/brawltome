import { gamesGroups } from './games-played'
import { roundedShare, sum } from './ladder'
import { StatsSection } from './StatsSection'
import type { RegionChoice } from './stats-data'
import { playersByGames, regionsIn, stats } from './stats-data'

export function GamesSection({ region }: { region: RegionChoice }) {
  const players = playersByGames(region)
  const alsoIn2v2 = sum(regionsIn(region).map((key) => stats.alsoIn2v2[key]))
  const groups = gamesGroups(players)
  const biggest = Math.max(...groups.map(({ share }) => share), 0.001)

  return (
    <StatsSection id="games" title="Games played" note="1v1 players with 10+ games">
      <dl className="flex flex-col gap-2.5">
        {groups.map(({ label, share }) => (
          <div key={label} className="numeric grid grid-cols-[7.25rem_minmax(0,1fr)_3rem] items-center gap-3">
            <dt className="text-sm font-semibold whitespace-nowrap text-text">{label} games</dt>
            <dd className="contents">
              <span className="h-7">
                <span
                  className="block h-full min-w-0.5 rounded-[0.1875rem] bg-primary/65"
                  style={{ width: `${(share / biggest) * 100}%` }}
                />
              </span>
              <span className="text-right font-bold text-strong">{roundedShare(share)}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="numeric mt-5 text-sm text-soft">
        <span className="font-bold text-strong">{roundedShare(alsoIn2v2 / Math.max(sum(players), 1))}</span> of them
        also play ranked 2v2
      </p>
    </StatsSection>
  )
}
