import { Link } from '@tanstack/react-router'
import { fixEncoding, formatWhole } from '../../lib'
import type { TopGuild } from '../../server/load-top-guilds'
import { guildNameColour } from '../guilds/guild-styles'
import { PlaceCell } from '../leaderboard/row/PlaceCell'
import { columnLabel } from '../player/player-styles'
import { rowLinkStyle } from '../table-styles'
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

export function TopGuildRow({ guild, place }: { guild: TopGuild; place: number }) {
  const guildPoints = guild.guildPoints === null ? '—' : formatWhole(guild.guildPoints)

  return (
    <tr className={`relative h-14 rounded-md even:bg-black/[0.08] hover:bg-white/[0.05] md:h-12 ${topGuildsGridStyle}`}>
      <td className="[--place-number:auto]">
        <PlaceCell place={guild.rank ?? place} dayChange={null} isFound={false} />
      </td>
      <td className="min-w-0">
        {/* each preloaded guild page is several internal reads */}
        <Link
          to="/guild/$id"
          params={{ id: String(guild.clanId) }}
          preload={false}
          className={`block truncate text-base font-semibold transition-colors hover:text-primary ${rowLinkStyle} ${guildNameColour(guild.tier)}`}
        >
          {fixEncoding(guild.clanName)}
        </Link>
      </td>
      <td className="text-right numeric text-lg font-bold text-strong">{guildPoints}</td>
      <td className={`${statStyle} ${lifetimeXpColumnStyle}`}>{formatWhole(guild.lifetimeXp)}</td>
      <td className={`${statStyle} max-md:hidden`}>{formatWhole(guild.memberCount)}</td>
    </tr>
  )
}
