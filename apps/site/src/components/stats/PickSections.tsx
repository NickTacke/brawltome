import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { formatGrouped } from '../player/player-format'
import { sectionTitle, statLabel } from '../player/player-styles'
import { CardStat } from '../player/StatCells'
import { TileGrid } from '../player/TileGrid'
import { regionOption } from '../regions'
import type { LegendStats, RegionChoice } from './stats-data'
import {
  coveredRegions,
  isEdgeClear,
  legendShare,
  legendsByShare,
  percent,
  pickRegion,
  points,
  stats,
  weaponShare,
} from './stats-data'

const legendTileRem = 4.25
const legendCollapsedRows = 3
const weaponColumnsClass = 'grid-cols-8 min-[1500px]:grid-cols-[repeat(var(--tile-count),minmax(0,1fr))]'
const tallestWeaponBarRem = 5
const strongestFramePercent = 75

function SectionHead({ id, title, region }: { id: string; title: string; region: RegionChoice }) {
  const shownRegion = pickRegion(region)
  const players = shownRegion === 'all' ? stats.players : stats.regionPlayers[shownRegion]

  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
      <h2 id={id} className={sectionTitle}>
        {title}
      </h2>
      <span className="numeric text-[0.8125rem] text-soft">
        {shownRegion !== region && `Not enough ${regionOption(region)?.label} players yet, showing global. `}
        Picks of <span className="font-bold text-strong">{formatGrouped(players)}</span> Platinum and Diamond players
      </span>
    </div>
  )
}

function Edge({ legend }: { legend: LegendStats }) {
  if (!isEdgeClear(legend)) {
    return <span className="text-soft">Even</span>
  }

  return <span className={legend.winEdge > 0 ? 'text-emerald-400' : 'text-red-400'}>{points(legend.winEdge)}</span>
}

function WeaponIcons({ weapons }: { weapons: string[] }) {
  return (
    <span className="mt-1 flex gap-1">
      {weapons.map((weapon) => (
        <img key={weapon} src={`/images/weapons/${weapon}.svg`} alt={weapon} className="size-5" />
      ))}
    </span>
  )
}

function LegendCard({ legend, region }: { legend: LegendStats; region: RegionChoice }) {
  return (
    <>
      <div className="flex items-center gap-2.5">
        <img
          src={legendAvatarUrl(legend.key)}
          alt=""
          className="size-11 rounded-md bg-raised object-cover object-top"
        />
        <div className="min-w-0">
          <div className="truncate font-bold text-strong">{legend.name}</div>
          <WeaponIcons weapons={legend.weapons} />
        </div>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <CardStat label="Pick rate">{percent(legendShare(legend, region))}</CardStat>
        <CardStat label="Win vs usual">
          <Edge legend={legend} />
        </CardStat>
      </div>
    </>
  )
}

function LegendTile({ legend, share, highest, isSelected }: LegendTileProps) {
  const framePercent = Math.round((share / highest) * strongestFramePercent)

  return (
    <span
      className={`block overflow-hidden rounded-lg p-[0.125rem] pb-0 transition-transform duration-150 group-hover:scale-105 motion-reduce:group-hover:scale-100 ${isSelected ? 'ring-2 ring-primary' : ''}`}
      style={{ backgroundColor: `color-mix(in srgb, var(--color-primary) ${framePercent}%, var(--color-raised))` }}
    >
      <img
        src={legendAvatarUrl(legend.key)}
        alt=""
        loading="lazy"
        className="block aspect-square w-full rounded-md bg-raised object-cover object-top"
      />
      <span className="numeric block py-0.5 text-center text-[0.8125rem] leading-tight font-bold tracking-tight text-strong">
        {percent(share)}
      </span>
    </span>
  )
}

type LegendTileProps = { legend: LegendStats; share: number; highest: number; isSelected: boolean }

type DetailHeadProps = { image: string; title: string; onClose: () => void; children?: ReactNode }

function DetailHead({ image, title, onClose, children }: DetailHeadProps) {
  return (
    <div className="flex items-center gap-3">
      <img src={image} alt="" className="size-10 shrink-0 rounded-md object-cover object-top" />
      <div className="min-w-0 flex-1">
        <div className="text-lg leading-tight font-bold text-strong">{title}</div>
        {children}
      </div>
      <button
        type="button"
        aria-label="Close details"
        onClick={onClose}
        className="text-soft transition-colors hover:text-strong"
      >
        <X className="size-5" aria-hidden="true" />
      </button>
    </div>
  )
}

function DetailFigure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className={statLabel}>{label}</div>
      <div className="numeric mt-1 text-2xl leading-none font-bold tracking-tight text-strong">{children}</div>
    </div>
  )
}

function LegendDetail({ legend, region, onClose }: { legend: LegendStats; region: RegionChoice; onClose: () => void }) {
  const place = legendsByShare(region).indexOf(legend) + 1
  const highest = Math.max(...coveredRegions.map((key) => legend.regionShare[key]), 0.001)

  return (
    <div className="space-y-4">
      <DetailHead image={legendAvatarUrl(legend.key)} title={legend.name} onClose={onClose}>
        <WeaponIcons weapons={legend.weapons} />
      </DetailHead>
      <div className="flex flex-wrap items-start gap-x-12 gap-y-4">
        <DetailFigure label="Pick rate">
          {percent(legendShare(legend, region))}{' '}
          <span className="text-sm font-normal tracking-normal text-soft">
            {place} of {stats.legends.length}
          </span>
        </DetailFigure>
        <DetailFigure label="Win rate vs usual">
          <Edge legend={legend} />{' '}
          <span className="text-sm font-normal tracking-normal text-soft">
            ± {(legend.winEdgeMargin * 100).toFixed(1)}
          </span>
        </DetailFigure>
        <div className="min-w-60 flex-1">
          <div className={`${statLabel} mb-1.5`}>Pick rate by region</div>
          {coveredRegions.map((key) => (
            <div key={key} className="flex h-6 items-center gap-3 text-sm">
              {regionOption(key)?.flag}
              <span className="h-2 flex-1">
                <span
                  className="block h-full rounded-r-[0.1875rem] bg-primary/70"
                  style={{ width: `${(legend.regionShare[key] / highest) * 100}%` }}
                />
              </span>
              <span className="numeric w-12 text-right font-bold text-strong">{percent(legend.regionShare[key])}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function LegendPicks({ region }: { region: RegionChoice }) {
  const shownRegion = pickRegion(region)
  const legends = legendsByShare(shownRegion)
  const highest = Math.max(...legends.map((legend) => legendShare(legend, shownRegion)))

  return (
    <section aria-labelledby="legends">
      <SectionHead id="legends" title="Legends" region={region} />
      <div className="mt-3">
        <TileGrid
          items={legends}
          keyOf={(legend) => legend.key}
          labelOf={(legend) => legend.name}
          minimumTileRem={legendTileRem}
          collapsedRows={legendCollapsedRows}
          renderTile={(legend, isSelected) => (
            <LegendTile
              legend={legend}
              share={legendShare(legend, shownRegion)}
              highest={highest}
              isSelected={isSelected}
            />
          )}
          renderCard={(legend) => <LegendCard legend={legend} region={shownRegion} />}
          renderDetail={(legend, close) => <LegendDetail legend={legend} region={shownRegion} onClose={close} />}
        />
      </div>
    </section>
  )
}

function WeaponColumn({ weapon, share, highest, isSelected }: WeaponColumnProps) {
  return (
    <span className="flex h-full flex-col justify-end">
      <span className="numeric block text-center text-xs font-bold text-soft group-hover:text-strong">
        {percent(share)}
      </span>
      <span
        className="mx-auto mt-1 block w-3/5 rounded-t-[0.1875rem] bg-primary/55 transition-colors group-hover:bg-primary"
        style={{ height: `${(share / highest) * tallestWeaponBarRem}rem` }}
      />
      <img
        src={`/images/weapons/${weapon}.svg`}
        alt=""
        loading="lazy"
        className={`mx-auto mt-1 block aspect-square w-[84%] max-w-14 rounded-md object-contain transition-[filter,transform] duration-150 group-hover:scale-105 group-hover:brightness-125 motion-reduce:group-hover:scale-100 ${isSelected ? 'ring-2 ring-primary' : ''}`}
      />
    </span>
  )
}

type WeaponColumnProps = { weapon: string; share: number; highest: number; isSelected: boolean }

function legendsWith(weapon: string, region: RegionChoice): LegendStats[] {
  return legendsByShare(region).filter((legend) => legend.weapons.includes(weapon))
}

function WeaponCard({ weapon, region }: { weapon: string; region: RegionChoice }) {
  const legends = legendsWith(weapon, region)

  return (
    <>
      <div className="flex items-center gap-2.5">
        <img src={`/images/weapons/${weapon}.svg`} alt="" className="size-10 shrink-0" />
        <div className="min-w-0">
          <div className="font-bold text-strong">{weapon}</div>
          <div className="numeric text-xs text-soft">On {percent(weaponShare(weapon, region))} of picked legends</div>
        </div>
      </div>
      <div className="mt-2.5 flex gap-1.5">
        {legends.slice(0, 5).map((legend) => (
          <img
            key={legend.key}
            src={legendAvatarUrl(legend.key)}
            alt={legend.name}
            className="size-10 rounded-md bg-raised object-cover object-top"
          />
        ))}
      </div>
    </>
  )
}

function WeaponDetail({ weapon, region, onClose }: { weapon: string; region: RegionChoice; onClose: () => void }) {
  return (
    <div className="space-y-4">
      <DetailHead image={`/images/weapons/${weapon}.svg`} title={weapon} onClose={onClose} />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-x-2.5 gap-y-3">
        {legendsWith(weapon, region).map((legend) => (
          <li key={legend.key} className="min-w-0 text-center">
            <img
              src={legendAvatarUrl(legend.key)}
              alt=""
              className="aspect-square w-full rounded-md bg-raised object-cover object-top"
            />
            <span className="mt-1 block truncate text-xs font-semibold text-text">{legend.name}</span>
            <span className="numeric block text-xs text-soft">{percent(legendShare(legend, region))}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function WeaponPicks({ region }: { region: RegionChoice }) {
  const shownRegion = pickRegion(region)
  const weapons = [...stats.weapons].sort(
    (left, right) => weaponShare(right, shownRegion) - weaponShare(left, shownRegion),
  )

  const highest = Math.max(...weapons.map((weapon) => weaponShare(weapon, shownRegion)))

  return (
    <section aria-labelledby="weapons">
      <SectionHead id="weapons" title="Weapons" region={region} />
      <div className="mt-3">
        <TileGrid
          items={weapons}
          keyOf={(weapon) => weapon}
          labelOf={(weapon) => weapon}
          columnsClass={weaponColumnsClass}
          renderTile={(weapon, isSelected) => (
            <WeaponColumn
              weapon={weapon}
              share={weaponShare(weapon, shownRegion)}
              highest={highest}
              isSelected={isSelected}
            />
          )}
          renderCard={(weapon) => <WeaponCard weapon={weapon} region={shownRegion} />}
          renderDetail={(weapon, close) => <WeaponDetail weapon={weapon} region={shownRegion} onClose={close} />}
        />
      </div>
    </section>
  )
}
