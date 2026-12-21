import { Link } from '@tanstack/react-router'
import { fixEncoding } from '../../lib'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { nameLinkStyle } from '../home/RankedTable'
import { formatChange } from '../queue/queue-format'
import { regionOption } from '../regions'
import { StatsSection } from './StatsSection'
import type { Climber, RegionChoice } from './stats-data'
import { biggestClimbers } from './stats-data'

const shownClimbers = 6

function ClimberRow({ climber, isRegionShown }: { climber: Climber; isRegionShown: boolean }) {
  const name = fixEncoding(climber.name)

  return (
    <li className="group relative flex h-12 items-center gap-3 border-b border-line/25 last:border-b-0">
      <img
        src={legendAvatarUrl(climber.legend)}
        alt=""
        loading="lazy"
        className="size-9 shrink-0 rounded-md bg-raised object-cover object-top"
      />
      <div className="min-w-0 flex-1">
        <Link
          to="/player/$id"
          params={{ id: String(climber.id) }}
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

export function ClimbersSection({ region }: { region: RegionChoice }) {
  const climbers = biggestClimbers(region, shownClimbers)

  return (
    <StatsSection id="climbers" title="Biggest climbers" note="Top 1,000, last 24 hours">
      {climbers.length > 0 ? (
        <ol>
          {climbers.map((climber) => (
            <ClimberRow key={climber.id} climber={climber} isRegionShown={region === 'all'} />
          ))}
        </ol>
      ) : (
        <p className="py-6 text-soft">No one yet.</p>
      )}
    </StatsSection>
  )
}
