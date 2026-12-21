import type { DayClimbersContract } from '@brawltome/contracts'
import { Link } from '@tanstack/react-router'
import { fixEncoding } from '../../lib'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { nameLinkStyle } from '../home/RankedTable'
import { formatChange } from '../queue/queue-format'
import { regionOption } from '../regions'
import type { Climber } from './biggest-climbers'
import { biggestClimbers } from './biggest-climbers'
import { StatsSection } from './StatsSection'
import type { RegionChoice } from './stats-regions'

const shownClimbers = 6

function ClimberRow({ climber, isRegionShown }: { climber: Climber; isRegionShown: boolean }) {
  const name = fixEncoding(climber.name)

  return (
    <li className="group relative flex h-12 items-center gap-3 border-b border-line/25 last:border-b-0">
      <img
        src={legendAvatarUrl(climber.bestLegendNameKey)}
        alt=""
        loading="lazy"
        className="size-9 shrink-0 rounded-md bg-raised object-cover object-top"
      />
      <div className="min-w-0 flex-1">
        <Link
          to="/player/$id"
          params={{ id: String(climber.brawlhallaId) }}
          preload={false}
          title={name}
          className={`${nameLinkStyle} leading-tight`}
        >
          {name}
        </Link>
        <div className="numeric mt-0.5 truncate text-xs text-soft">
          #{climber.fromPlace} → #{climber.toPlace}
          {isRegionShown && ` in ${regionOption(climber.region)?.label}`}
        </div>
      </div>
      <div className="numeric shrink-0 text-right">
        <div className="leading-tight font-bold text-emerald-400">
          {formatChange(climber.toRating - climber.fromRating)}
        </div>
        <div className="mt-0.5 text-xs text-soft">{climber.toRating} Elo</div>
      </div>
    </li>
  )
}

type ClimbersSectionProps = { climbers: DayClimbersContract; region: RegionChoice }

export function ClimbersSection({ climbers: regions, region }: ClimbersSectionProps) {
  const climbers = biggestClimbers(regions, region, shownClimbers)

  return (
    <StatsSection id="climbers" title="Biggest climbers" note="Top 1,000 per region, last 24 hours">
      {climbers.length > 0 ? (
        <ol>
          {climbers.map((climber) => (
            <ClimberRow key={climber.brawlhallaId} climber={climber} isRegionShown={region === 'all'} />
          ))}
        </ol>
      ) : (
        <p className="py-6 text-soft">No one from {regionOption(region)?.label} yet.</p>
      )}
    </StatsSection>
  )
}
