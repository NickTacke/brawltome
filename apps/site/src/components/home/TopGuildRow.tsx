import { Link } from '@tanstack/react-router'
import { formatWhole } from '../../lib'
import type { GuildStanding } from '../../server/guild-board'
import { guildNameColour, rankInWreath } from '../guilds/guild-styles'
import { LastWeekRank } from '../guilds/WeeklyRank'
import { PlaceCell } from '../leaderboard/row/PlaceCell'
import { columnLabel } from '../player/player-styles'
import { aboveRowLinkStyle, rowLinkStyle } from '../table-styles'
import { lifetimeXpColumnStyle, topGuildsGridStyle } from './top-columns'

const numberLabel = `${columnLabel} text-right!`
const statStyle = 'text-right numeric text-sm text-soft'

export function TopGuildsHead() {
  return (
    <tr className={`h-10 ${topGuildsGridStyle}`}>
      <th scope="col" className={columnLabel}>
        #
      </th>
      <th scope="col" className={columnLabel}>
        Guild
      </th>
      <th scope="col" className={numberLabel}>
        Points
      </th>
      <th scope="col" className={`${numberLabel} ${lifetimeXpColumnStyle}`}>
        Lifetime XP
      </th>
      <th scope="col" className={numberLabel}>
        Members
      </th>
    </tr>
  )
}

export function TopGuildRow({ standing }: { standing: GuildStanding }) {
  const { place, guild } = standing
  const weekRank = rankInWreath({ tier: guild.tier, weekRank: guild.lastWeek.rank })
  const guildPoints = guild.guildPoints === null ? '—' : formatWhole(guild.guildPoints)

  return (
    <tr className={`relative h-14 rounded-md even:bg-black/[0.08] hover:bg-white/[0.05] md:h-12 ${topGuildsGridStyle}`}>
      <td className="[--place-number:auto]">
        <PlaceCell place={place} isFound={false} />
      </td>
      <td className="min-w-0">
        {/* each preloaded guild page is several internal reads */}
        <Link
          to="/guild/$id"
          params={{ id: String(guild.id) }}
          preload={false}
          className={`flex items-center gap-2 text-base font-semibold transition-colors hover:text-primary ${rowLinkStyle} ${guildNameColour(guild.tier)}`}
        >
          <span className="truncate">{guild.name}</span>
          {weekRank !== null && (
            // over the row's link that it is part of, so its note shows
            <span className={`shrink-0 max-md:hidden ${aboveRowLinkStyle}`}>
              <LastWeekRank rank={weekRank} />
            </span>
          )}
        </Link>
      </td>
      <td className="text-right numeric text-lg font-bold text-strong">{guildPoints}</td>
      <td className={`${statStyle} ${lifetimeXpColumnStyle}`}>{formatWhole(guild.lifetimeXp)}</td>
      <td className={`${statStyle} max-md:hidden`}>
        {guild.memberCount === null ? '—' : formatWhole(guild.memberCount)}
      </td>
    </tr>
  )
}
