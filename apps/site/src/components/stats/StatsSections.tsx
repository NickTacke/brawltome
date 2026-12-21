import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { sectionTitle } from '../player/player-styles'
import { regionOption } from '../regions'
import { boardTone } from './board-tone'
import { LegendTile } from './LegendTile'
import { statsRegions } from './regions'
import { Swarm } from './Swarm'
import type { LegendStats } from './stats-data'
import { eloBandLabels, isRegionFavourite, percent, regionLift, stats } from './stats-data'

type SelectProps = { onSelect: (key: string) => void }

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-6">
        <h2 className={sectionTitle}>{title}</h2>
        {note && <span className="text-sm text-soft">{note}</span>}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function AxisEnds({ left, middle, right }: { left: string; middle?: string; right: string }) {
  return (
    <div className="mt-2 grid grid-cols-3 border-t border-line pt-2 text-sm font-semibold text-soft">
      <span>{left}</span>
      <span className="text-center">{middle}</span>
      <span className="text-right">{right}</span>
    </div>
  )
}

const edgeReach = 0.037

export function WinSection({ onSelect }: SelectProps) {
  const items = stats.legends
    .filter(({ winEdgeMargin }) => winEdgeMargin < 0.03)
    .map((legend) => ({
      key: legend.key,
      position: 0.5 + legend.winEdge / edgeReach / 2,
      sizeRem: 3.25,
      node: (
        <button
          type="button"
          aria-label={legend.name}
          title={legend.name}
          onClick={() => onSelect(legend.key)}
          className="size-full"
        >
          <LegendTile
            legend={legend}
            tone={boardTone(legend, { metric: 'wins', region: 'all', band: null, player: null })}
          />
        </button>
      ),
    }))

  return (
    <Section title="Who wins more than usual" note="Points above or below the same players’ overall win rate">
      <Swarm items={items} />
      <AxisEnds left="Wins less" middle="As usual" right="Wins more" />
    </Section>
  )
}

function favouritesOf(region: (typeof statsRegions)[number]): LegendStats[] {
  return stats.legends
    .filter((legend) => isRegionFavourite(legend, region))
    .sort((left, right) => regionLift(right, region) - regionLift(left, region))
    .slice(0, 5)
}

export function RegionSection({ onSelect }: SelectProps) {
  return (
    <Section title="Regional favourites" note="Picked this many times more than in the other regions">
      <div className="grid gap-x-14 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
        {statsRegions.map((region) => {
          const favourites = favouritesOf(region)
          const option = regionOption(region)

          return (
            <div key={region} className="flex h-[4.5rem] items-center gap-4">
              <span className="flex w-24 shrink-0 flex-col gap-2 text-sm font-semibold text-text">
                {option?.flag}
                {option?.label}
              </span>
              {favourites.map((legend) => (
                <button
                  key={legend.key}
                  type="button"
                  title={`${legend.name}: ${percent(legend.regionShare[region])}`}
                  aria-label={legend.name}
                  onClick={() => onSelect(legend.key)}
                  className="h-[4.25rem] w-[3.75rem]"
                >
                  <LegendTile
                    legend={legend}
                    tone={{
                      value: `×${regionLift(legend, region).toFixed(1)}`,
                      frame: 'color-mix(in oklab, var(--color-primary) 55%, var(--color-raised))',
                      brightness: 1,
                    }}
                  />
                </button>
              ))}
              {favourites.length === 0 && <span className="text-sm text-soft">Plays like everyone else</span>}
            </div>
          )
        })}
      </div>
    </Section>
  )
}

const moverKeys = ['priya', 'bodvar', 'petra', 'orion', 'nix']
const tallestPortraitRem = 7
const highestMoverShare = 0.039

export function EloSection({ onSelect }: SelectProps) {
  const movers = moverKeys.flatMap((key) => stats.legends.find((legend) => legend.key === key) ?? [])

  return (
    <Section title="Changes as you climb" note="Portrait size is pick rate, from below 2000 to 2400+">
      <div className="grid gap-x-12 gap-y-8 md:grid-cols-2 xl:grid-cols-5">
        {movers.map((legend) => (
          <button key={legend.key} type="button" onClick={() => onSelect(legend.key)} className="text-left">
            <span className="flex h-[7rem] items-end gap-1">
              {legend.eloShare.map((share, band) => (
                <img
                  key={eloBandLabels[band]}
                  src={legendAvatarUrl(legend.key)}
                  alt=""
                  title={`${eloBandLabels[band]}: ${percent(share)}`}
                  className="rounded-md bg-raised object-cover"
                  style={{ width: `${(share / highestMoverShare) * tallestPortraitRem * 0.72}rem`, aspectRatio: '1' }}
                />
              ))}
            </span>
            <span className="mt-2 flex items-baseline gap-2">
              <span className="font-bold text-strong">{legend.name}</span>
              <span className="numeric text-sm text-soft">
                {percent(legend.eloShare[0])} → {percent(legend.eloShare[3])}
              </span>
            </span>
          </button>
        ))}
      </div>
    </Section>
  )
}

const fastestKoSeconds = 50
const slowestKoSeconds = 72.5

export function WeaponSection() {
  const items = stats.weapons.map((weapon) => ({
    key: weapon.name,
    position: (weapon.secondsPerKo - fastestKoSeconds) / (slowestKoSeconds - fastestKoSeconds),
    sizeRem: 3.5,
    node: (
      <span className="flex size-full flex-col items-center" title={weapon.name}>
        <img src={`/images/weapons/${weapon.name}.svg`} alt={weapon.name} className="min-h-0 flex-1" />
        <span className="numeric text-xs leading-4 font-bold text-text">{Math.round(weapon.secondsPerKo)}s</span>
      </span>
    ),
  }))

  return (
    <Section title="Fastest weapons to KO" note="Seconds held for each KO, all modes">
      <Swarm items={items} />
      <AxisEnds left="Fast" right="Slow" />
    </Section>
  )
}
