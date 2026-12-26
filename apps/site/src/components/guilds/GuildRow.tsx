import type { GuildContract } from '@brawltome/contracts'
import { Link } from '@tanstack/react-router'
import type { GuildStanding } from '../../server/guild-board'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { rowElementId } from '../leaderboard/board-row'
import { aboveRowLinkStyle, rowLinkStyle } from '../table-styles'
import { GuildPlace } from './GuildPlace'
import type { GuildOrder } from './guild-board-search'
import {
  guildColumnsStyle,
  guildNameColour,
  rankInWreath,
  ranksColumnStyle,
  topPlayerColumnStyle,
} from './guild-styles'
import { NumberCells } from './NumberCells'
import { RankBar } from './RankBar'
import { LastWeekRank } from './WeeklyRank'

function GuildName({ guild, order }: { guild: GuildContract; order: GuildOrder }) {
  const weekRank = order === 'lastWeek' ? null : rankInWreath({ tier: guild.tier, weekRank: guild.lastWeek.rank })

  return (
    <Link
      to="/guild/$id"
      params={{ id: String(guild.id) }}
      className={`flex items-center gap-2 text-base font-semibold transition-colors hover:text-primary ${rowLinkStyle} ${guildNameColour(guild.tier)}`}
    >
      <span dir="auto" className="truncate">
        {guild.name}
      </span>
      {weekRank !== null && (
        // over the row's link that it is part of, so its note shows
        <span className={`shrink-0 max-xl:hidden ${aboveRowLinkStyle}`}>
          <LastWeekRank rank={weekRank} />
        </span>
      )}
    </Link>
  )
}

type TopPlayerProps = {
  player: NonNullable<GuildContract['oneVsOne']['bestPlayer']>
  legend: string | null
  skinId: number | null
}

function TopPlayer({ player, legend, skinId }: TopPlayerProps) {
  return (
    <Link
      to="/player/$id"
      params={{ id: String(player.brawlhallaId) }}
      className={`group/player inline-flex max-w-full items-center gap-3 align-middle ${aboveRowLinkStyle}`}
    >
      <span className="size-9 shrink-0 overflow-hidden rounded-md bg-raised">
        <img
          src={legendAvatarUrl(legend, skinId)}
          alt=""
          loading="lazy"
          className="size-full object-cover object-top"
        />
      </span>
      <span className="numeric text-sm text-soft">{player.rating}</span>
      <span
        dir="auto"
        className="min-w-0 truncate text-sm font-medium text-text transition-colors group-hover/player:text-primary"
      >
        {player.name ?? 'Unknown'}
      </span>
    </Link>
  )
}

type GuildRowProps = { standing: GuildStanding; order: GuildOrder; isFound: boolean }

export function GuildRow({ standing, order, isFound }: GuildRowProps) {
  const { guild, bestPlayerLegend, bestPlayerSkinId } = standing
  const { bestPlayer } = guild.oneVsOne
  const backgroundStyle = isFound ? 'bg-white/[0.15]' : 'even:bg-black/[0.08] hover:bg-white/[0.05]'

  return (
    <tr
      id={rowElementId(guild.id)}
      className={`relative h-14 rounded-md md:h-12 ${backgroundStyle} ${guildColumnsStyle}`}
    >
      <td>
        <GuildPlace standing={standing} order={order} />
      </td>
      <td className="min-w-0">
        <GuildName guild={guild} order={order} />
        <span className="@container flex h-5 items-center md:hidden">
          <RankBar tiers={guild.oneVsOne.tiers} />
        </span>
      </td>
      <NumberCells guild={guild} order={order} />
      <td className={ranksColumnStyle}>
        <span className="@container flex items-center">
          <RankBar tiers={guild.oneVsOne.tiers} />
        </span>
      </td>
      <td className={topPlayerColumnStyle}>
        {bestPlayer && <TopPlayer player={bestPlayer} legend={bestPlayerLegend} skinId={bestPlayerSkinId} />}
      </td>
      <td className="text-right numeric text-sm text-soft max-lg:hidden">
        {guild.memberCount ?? '–'}
        <span className="mx-1 text-soft/40">/</span>
        <span className="text-soft/70">{guild.memberLimit}</span>
      </td>
    </tr>
  )
}
