import { useCallback } from 'react'
import type { FoundGuild } from '../../server/guild-board'
import { findGuild } from '../../server/guild-board'
import { BoardFind } from '../leaderboard/find/BoardFind'
import { HighlightedText } from '../search/HighlightedText'
import type { GuildOrder } from './guild-board-search'
import { guildNameColour } from './guild-styles'
import { GuildNumber, numberOf } from './NumberCells'

type FoundGuildFactsProps = { found: FoundGuild; query: string; order: GuildOrder }

function FoundGuildFacts({ found, query, order }: FoundGuildFactsProps) {
  const { place, guild } = found

  return (
    <>
      <span className="min-w-7 shrink-0 text-left numeric text-sm text-soft">{place}</span>
      <span dir="auto" className={`min-w-0 flex-1 truncate text-left font-semibold ${guildNameColour(guild.tier)}`}>
        <HighlightedText text={guild.name} query={query} />
      </span>
      <span className="shrink-0 text-right numeric font-semibold text-strong">
        <GuildNumber value={numberOf(guild, order)} column={order} isRanked={false} />
      </span>
    </>
  )
}

export function GuildFind({ order, onFind }: { order: GuildOrder; onFind: (found: FoundGuild) => void }) {
  const find = useCallback((text: string) => findGuild({ data: { order, text } }), [order])

  return (
    <BoardFind
      label="Find a guild or a place on this board"
      placeholder="Guild or place"
      find={find}
      rowKey={({ guild }) => String(guild.id)}
      renderRow={(found, query) => <FoundGuildFacts found={found} query={query} order={order} />}
      onFind={onFind}
    />
  )
}
