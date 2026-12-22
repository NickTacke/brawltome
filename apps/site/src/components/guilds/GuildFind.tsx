import { useCallback } from 'react'
import { fixEncoding } from '../../lib'
import type { FoundGuild } from '../../server/guild-board'
import { findGuild } from '../../server/guild-board'
import { BoardFind } from '../leaderboard/find/BoardFind'
import { HighlightedText } from '../search/HighlightedText'
import type { GuildOrder } from './guild-board-search'
import { guildNameColour } from './guild-styles'
import { GuildNumber } from './NumberCells'

function FoundGuildFacts({ guild, query, order }: { guild: FoundGuild; query: string; order: GuildOrder }) {
  return (
    <>
      <span className="min-w-7 shrink-0 text-left numeric text-sm text-soft">{guild.place}</span>
      <span dir="auto" className={`min-w-0 flex-1 truncate text-left font-semibold ${guildNameColour(guild.tier)}`}>
        <HighlightedText text={fixEncoding(guild.clanName)} query={query} />
      </span>
      <span className="shrink-0 text-right numeric font-semibold text-strong">
        <GuildNumber guild={guild} column={order} isRanked={false} />
      </span>
    </>
  )
}

export function GuildFind({ order, onFind }: { order: GuildOrder; onFind: (guild: FoundGuild) => void }) {
  const find = useCallback((text: string) => findGuild({ data: { order, text } }), [order])

  return (
    <BoardFind
      label="Find a guild or a place on this board"
      placeholder="Guild or place"
      find={find}
      rowKey={({ clanId }) => String(clanId)}
      renderRow={(guild, query) => <FoundGuildFacts guild={guild} query={query} order={order} />}
      onFind={onFind}
    />
  )
}
