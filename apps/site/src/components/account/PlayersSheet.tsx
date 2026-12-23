import { useState } from 'react'
import type { PinnedPlayerRow, Verification } from './account-model'
import { sheetStyle } from './account-styles'
import { lineStyleAt, ownLineStyle } from './line-styles'
import { OwnPlayer } from './OwnPlayer'
import { PinnedPlayers, SuggestedPlayers } from './PinnedPlayers'
import { SeasonChart } from './SeasonChart'

export type PinWrites = {
  isBusy: boolean
  move: (brawlhallaId: number, step: -1 | 1) => void
  unpin: (brawlhallaId: number) => void
  pin: (brawlhallaId: number) => void
}

type PlayersSheetProps = {
  verification: Verification
  verifySteamUrl: string
  pins: PinnedPlayerRow[]
  suggestions: PinnedPlayerRow[]
  writes: PinWrites
}

// beside the list the chart is as tall as the list. stacked under it, it grows with the faces it has to hold
const chartStyle =
  'flex h-[clamp(16rem,calc(var(--lines)*2.5rem),34rem)] flex-col xl:sticky xl:top-6 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:h-auto xl:max-h-[calc(100dvh-3rem)] xl:min-h-[18rem]'

// the visitor and the players they follow, as a list and as this season's lines. hovering either lifts the other
export function PlayersSheet({ verification, verifySteamUrl, pins, suggestions, writes }: PlayersSheetProps) {
  const [highlightedId, setHighlightedId] = useState<number | null>(null)
  const own = verification.status === 'verified' ? verification.player : null
  const listed = pins.length > 0 ? pins : suggestions
  const lineOf = (brawlhallaId: number) => lineStyleAt(listed.findIndex((row) => row.brawlhallaId === brawlhallaId))
  const drawnOwn = own ? [{ ...own, line: ownLineStyle }] : []
  const drawn = [...drawnOwn, ...listed.map((row) => ({ ...row, line: lineOf(row.brawlhallaId) }))]
  const list = { lineOf, highlightedId, onHighlight: setHighlightedId }

  return (
    <div className={`${sheetStyle} xl:grid-rows-[auto_minmax(0,1fr)]`}>
      <OwnPlayer verification={verification} verifySteamUrl={verifySteamUrl} onHighlight={setHighlightedId} />
      <div className={chartStyle} style={{ '--lines': drawn.length }}>
        <SeasonChart
          players={drawn}
          ownId={own?.brawlhallaId ?? null}
          highlightedId={highlightedId}
          onHighlight={setHighlightedId}
        />
      </div>
      <div className="xl:col-start-1 xl:row-start-2">
        {pins.length > 0 && (
          <PinnedPlayers pins={pins} isBusy={writes.isBusy} onMove={writes.move} onUnpin={writes.unpin} {...list} />
        )}
        {pins.length === 0 && suggestions.length > 0 && (
          <SuggestedPlayers suggestions={suggestions} isBusy={writes.isBusy} onPin={writes.pin} {...list} />
        )}
        {listed.length === 0 && <p className="text-soft">No pinned players yet</p>}
      </div>
    </div>
  )
}
