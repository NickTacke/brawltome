import { formatGrouped } from '../player/player-format'
import { sectionBody, sectionTitle, statLabel } from '../player/player-styles'
import { regionOption } from '../regions'
import {
  gamesPerPlayer,
  ladderCounts,
  lowestRating,
  medianRating,
  playerCount,
  playersAbove,
  roundedShare,
  tierAt,
} from './ladder'
import { statsRegions } from './regions'
import type { RegionChoice } from './stats-data'
import { stats } from './stats-data'

export function StatsHeading() {
  return (
    <div>
      <h1 className="text-4xl leading-[1.15] font-bold tracking-tight text-strong">Statistics</h1>
      <p className="mt-1 text-soft">Season {stats.season} so far</p>
    </div>
  )
}

function SideRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between py-1.5 text-sm">
      <span className="text-soft">{label}</span>
      <span className="numeric font-bold text-strong">{formatGrouped(value)}</span>
    </div>
  )
}

export function LadderTotals({ region }: { region: RegionChoice }) {
  const counts = ladderCounts(region)

  return (
    <section>
      <h2 className={sectionTitle}>Ranked 1v1</h2>
      <div className={`${sectionBody} flex items-end justify-between gap-6`}>
        <div>
          <div className={statLabel}>Players</div>
          <div className="numeric mt-1 text-5xl leading-none font-bold tracking-tight text-strong">
            {formatGrouped(playerCount(counts))}
          </div>
        </div>
        <div className="w-44 divide-y divide-line/50">
          <SideRow label="Median Elo" value={medianRating(counts)} />
          <SideRow label="Games per player" value={gamesPerPlayer(region)} />
        </div>
      </div>
    </section>
  )
}

type StandingProps = { region: RegionChoice; rating: number; onRating: (rating: number) => void }

export function Standing({ region, rating, onRating }: StandingProps) {
  const counts = ladderCounts(region)
  const above = playersAbove(counts, rating)
  const tier = tierAt(rating)

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h2 className={sectionTitle}>Your Elo</h2>
        <input
          type="number"
          inputMode="numeric"
          aria-label="Your Elo"
          min={lowestRating}
          value={rating}
          onFocus={(event) => event.target.select()}
          onChange={(event) => onRating(Number(event.target.value))}
          className="numeric h-9 w-24 rounded-control border border-line bg-transparent px-3 text-right font-bold text-strong [appearance:textfield] focus:border-primary focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
        />
      </div>
      <div className={`${sectionBody} flex items-center gap-4`}>
        <img src={`/images/banners/${tier.name}.png`} alt="" className="h-28 w-20 shrink-0 object-contain" />
        <div className="min-w-0">
          <div className="font-bold text-text">{tier.name}</div>
          <div className="numeric mt-1 text-5xl leading-none font-bold tracking-tight text-strong">
            Top {roundedShare(above / playerCount(counts))}
          </div>
          <div className="numeric mt-2.5 text-sm text-soft">
            <span className="font-bold text-strong">{formatGrouped(above)}</span> players at this Elo or higher
          </div>
        </div>
      </div>
    </section>
  )
}

type RegionListProps = { region: RegionChoice; onRegion: (region: RegionChoice) => void }

export function RegionList({ region, onRegion }: RegionListProps) {
  const rows = statsRegions
    .map((key) => ({ key, players: playerCount(stats.ladder[key]) }))
    .sort((left, right) => right.players - left.players)

  const most = Math.max(...rows.map(({ players }) => players))

  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className={sectionTitle}>Regions</h2>
        {region !== 'all' && (
          <button
            type="button"
            onClick={() => onRegion('all')}
            className="text-sm font-semibold text-soft transition-colors hover:text-strong"
          >
            Show global
          </button>
        )}
      </div>
      <div className={sectionBody}>
        {rows.map(({ key, players }) => {
          const isShown = region === 'all' || region === key

          return (
            <button
              key={key}
              type="button"
              aria-pressed={region === key}
              onClick={() => onRegion(region === key ? 'all' : key)}
              className={`group flex h-8 w-full items-center gap-3 text-left text-sm transition-opacity ${isShown ? '' : 'opacity-45 hover:opacity-100'}`}
            >
              {regionOption(key)?.flag}
              <span className="w-28 truncate font-semibold text-text group-hover:text-strong">
                {regionOption(key)?.label}
              </span>
              <span className="h-2 flex-1">
                <span
                  className="block h-full rounded-r-[0.1875rem] bg-primary/55 transition-colors group-hover:bg-primary"
                  style={{ width: `${(players / most) * 100}%` }}
                />
              </span>
              <span className="numeric w-14 text-right font-bold text-strong">{formatGrouped(players)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
