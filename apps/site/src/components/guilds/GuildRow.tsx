import { Link } from '@tanstack/react-router'
import { fixEncoding } from '../../lib'
import type { GuildEntry } from '../../server/guild-board'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { rowElementId } from '../leaderboard/board-row'
import { GuildPlace } from './GuildPlace'
import type { GuildOrder } from './guild-board-search'
import {
  guildColumnsStyle,
  guildNameColour,
  ranksColumnStyle,
  topGuildTier,
  topPlayerColumnStyle,
} from './guild-styles'
import { NumberCells } from './NumberCells'
import { RankBar } from './RankBar'
import { WeeklyRank } from './WeeklyRank'

function GuildName({ guild, order }: { guild: GuildEntry; order: GuildOrder }) {
  const isWeekRankShown = order !== 'lastWeek' && guild.tier === topGuildTier && guild.weekRank !== null

  return (
    <span className="flex items-center gap-2">
      {/* thirty rows, and each preloaded guild page is several internal reads */}
      <Link
        to="/guild/$id"
        params={{ id: String(guild.clanId) }}
        preload={false}
        dir="auto"
        className={`truncate text-base font-semibold transition-colors hover:text-primary ${guildNameColour(guild.tier)}`}
      >
        {fixEncoding(guild.clanName)}
      </Link>
      {isWeekRankShown && (
        <span title="Rank last week" className="shrink-0 max-xl:hidden">
          <span className="sr-only">Rank last week</span>
          <WeeklyRank rank={guild.weekRank ?? 0} />
        </span>
      )}
    </span>
  )
}

function TopPlayer({ player }: { player: NonNullable<GuildEntry['topPlayer']> }) {
  return (
    <span className="flex items-center gap-3">
      <span className="size-9 shrink-0 overflow-hidden rounded-md bg-raised">
        <img src={legendAvatarUrl(player.legend)} alt="" loading="lazy" className="size-full object-cover object-top" />
      </span>
      <span className="numeric text-sm text-soft">{player.rating}</span>
      <Link
        to="/player/$id"
        params={{ id: String(player.brawlhallaId) }}
        preload={false}
        dir="auto"
        className="min-w-0 truncate text-sm font-medium text-text transition-colors hover:text-primary"
      >
        {player.name === null ? 'Unknown' : fixEncoding(player.name)}
      </Link>
    </span>
  )
}

type GuildRowProps = { guild: GuildEntry; order: GuildOrder; fullBarMembers: number; isFound: boolean }

export function GuildRow({ guild, order, fullBarMembers, isFound }: GuildRowProps) {
  const backgroundStyle = isFound ? 'bg-white/[0.15]' : 'even:bg-black/[0.08] hover:bg-white/[0.05]'

  return (
    <tr id={rowElementId(guild.clanId)} className={`h-14 rounded-md md:h-12 ${backgroundStyle} ${guildColumnsStyle}`}>
      <td>
        <GuildPlace guild={guild} order={order} />
      </td>
      <td className="min-w-0">
        <GuildName guild={guild} order={order} />
        <span className="@container flex h-5 items-center md:hidden">
          <RankBar guild={guild} fullBarMembers={fullBarMembers} />
        </span>
      </td>
      <NumberCells guild={guild} order={order} />
      <td className={ranksColumnStyle}>
        <span className="@container flex items-center">
          <RankBar guild={guild} fullBarMembers={fullBarMembers} />
        </span>
      </td>
      <td className={topPlayerColumnStyle}>{guild.topPlayer && <TopPlayer player={guild.topPlayer} />}</td>
      <td className="text-right numeric text-sm text-soft max-lg:hidden">
        {guild.memberCount}
        <span className="mx-1 text-soft/40">/</span>
        <span className="text-soft/70">{guild.memberLimit}</span>
      </td>
    </tr>
  )
}
