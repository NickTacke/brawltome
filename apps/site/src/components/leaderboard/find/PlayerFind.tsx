import { useCallback } from 'react'
import type { FoundRow } from '../../../server/board-find'
import { findOnBoard } from '../../../server/board-find'
import { legendAvatarUrl } from '../../guild/legend-avatar-url'
import { entryPlayers } from '../../home/entry-players'
import type { BoardMode, BoardRegion } from '../../home/home-filters'
import { regionOption } from '../../regions'
import { HighlightedText } from '../../search/HighlightedText'
import { rowKey, teamName } from '../board-row'
import { BoardFind } from './BoardFind'

function FoundPlayers({ row }: { row: FoundRow }) {
  return (
    <span className="flex shrink-0 gap-0.5">
      {entryPlayers(row).map(({ brawlhallaId, name, bestLegendNameKey, lastSkinId }) => (
        <img
          key={`${brawlhallaId}-${name}`}
          src={legendAvatarUrl(bestLegendNameKey ?? null, lastSkinId)}
          alt=""
          className="size-8 rounded-md bg-raised object-cover object-top"
        />
      ))}
    </span>
  )
}

function FoundRowFacts({ row, query }: { row: FoundRow; query: string }) {
  const region = regionOption(row.region)

  return (
    <>
      <span className="min-w-7 shrink-0 text-left numeric text-sm text-soft">{row.standing}</span>
      <FoundPlayers row={row} />
      <span className="min-w-0 flex-1 truncate text-left font-semibold text-strong">
        <HighlightedText text={teamName(row)} query={query} />
      </span>
      <span title={region?.label} className="shrink-0">
        {region?.flag}
      </span>
      <span className="w-11 shrink-0 text-right numeric font-semibold text-strong">{row.rating}</span>
    </>
  )
}

type PlayerFindProps = {
  mode: BoardMode
  region: BoardRegion
  legend: string | undefined
  onFind: (row: FoundRow) => void
}

export function PlayerFind({ mode, region, legend, onFind }: PlayerFindProps) {
  const find = useCallback(
    (text: string) => findOnBoard({ data: { mode, region, legend, text } }),
    [mode, region, legend],
  )

  return (
    <BoardFind
      label="Find a player, a place or an Elo on this board"
      placeholder="Player, place or Elo"
      find={find}
      rowKey={(row) => `${rowKey(row)}-${row.standing}`}
      renderRow={(row, query) => <FoundRowFacts row={row} query={query} />}
      onFind={onFind}
    />
  )
}
