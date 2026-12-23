import { MAX_PINNED_PLAYERS } from '@brawltome/contracts'
import { useState } from 'react'
import type { PinnedPlayerRow, Verification } from './account-model'
import { sheetStyle } from './account-styles'
import { lineStyleAt, ownLineStyle } from './line-styles'
import { OwnPlayer } from './OwnPlayer'
import { PinnedPlayers } from './PinnedPlayers'
import { PinSearch } from './PinSearch'
import { SeasonChart } from './SeasonChart'
import { hasSeasonLine } from './season-chart'

export type PinWrites = {
  pinnedIds: ReadonlySet<number>
  isFull: boolean
  isBusy: boolean
  move: (brawlhallaId: number, step: -1 | 1) => void
  unpin: (brawlhallaId: number) => void
  pin: (brawlhallaId: number) => void
}

type PlayersSheetProps = {
  verification: Verification
  verifySteamUrl: string
  pins: PinnedPlayerRow[]
  writes: PinWrites
}

// beside the list the chart is as tall as the list. stacked under it, it grows with the faces it has to hold
const chartStyle =
  'flex h-[clamp(16rem,calc(var(--lines)*2.5rem),34rem)] flex-col xl:sticky xl:top-6 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:h-auto xl:max-h-[calc(100dvh-3rem)] xl:min-h-[18rem]'

// the visitor and the players they follow, as a list and as this season's lines. hovering either lifts the other.
// while nobody has a line there is no chart, and the list takes its place beside the visitor's player
export function PlayersSheet({ verification, verifySteamUrl, pins, writes }: PlayersSheetProps) {
  const [highlightedId, setHighlightedId] = useState<number | null>(null)
  const own = verification.status === 'verified' ? verification.player : null
  const lineOf = (brawlhallaId: number) => lineStyleAt(pins.findIndex((row) => row.brawlhallaId === brawlhallaId))
  const drawnOwn = own ? [{ ...own, line: ownLineStyle }] : []
  const drawn = [...drawnOwn, ...pins.map((row) => ({ ...row, line: lineOf(row.brawlhallaId) }))]
  const hasChart = drawn.some(hasSeasonLine)
  const taken = { pinnedIds: writes.pinnedIds, ownId: own?.brawlhallaId ?? null }

  return (
    <div className={`${sheetStyle} ${hasChart ? 'xl:grid-rows-[auto_minmax(0,1fr)]' : ''}`}>
      <OwnPlayer verification={verification} verifySteamUrl={verifySteamUrl} onHighlight={setHighlightedId} />
      {hasChart && (
        <div className={chartStyle} style={{ '--lines': drawn.length }}>
          <SeasonChart
            players={drawn}
            ownId={own?.brawlhallaId ?? null}
            highlightedId={highlightedId}
            onHighlight={setHighlightedId}
          />
        </div>
      )}
      <div className={hasChart ? 'xl:col-start-1 xl:row-start-2' : 'xl:mx-12'}>
        <PinnedPlayers
          pins={pins}
          isBusy={writes.isBusy}
          onMove={writes.move}
          onUnpin={writes.unpin}
          lineOf={lineOf}
          highlightedId={highlightedId}
          onHighlight={setHighlightedId}
        >
          {writes.isFull ? (
            <p className="flex h-11 items-center text-sm text-soft">
              {MAX_PINNED_PLAYERS} of {MAX_PINNED_PLAYERS} pinned
            </p>
          ) : (
            <PinSearch taken={taken} isBusy={writes.isBusy} onPin={writes.pin} />
          )}
        </PinnedPlayers>
      </div>
    </div>
  )
}
