import type { MatchSummaryContract, PlayerHistoryContract, SeasonStartContract } from '@brawltome/contracts'
import { useMemo, useRef, useState } from 'react'
import { formatDayAndMonth } from '../../../lib'
import { getMorePlayerMatches } from '../../../server/players'
import { useMatchPages } from '../../matches/list/use-match-pages'
import type { MatchList as LoadedMatches } from '../../matches/matches-model'
import { MobileCollapse } from '../MobileCollapse'
import { formatGrouped } from '../player-format'
import type { HistoryPoint } from '../rating-seasons'
import { lastPoint } from '../rating-seasons'
import type { ChartLine, ChartMode, LinesByMode } from './chart-lines'
import { linesByMode } from './chart-lines'
import type { ChartPart } from './chart-parts'
import { partsOf } from './chart-parts'
import { HistoryControls } from './HistoryControls'
import { MatchList } from './MatchList'
import { matchesInPart, matchesOfMode, playerMatches, teamPartners } from './player-matches'
import { RatingChart } from './RatingChart'
import { SeasonList } from './SeasonList'
import { SeasonSelect } from './SeasonSelect'
import type { PartsByWidth } from './use-pointed-part'

const sectionTitle = 'flex h-9 items-center text-xl font-bold text-strong'
const chartModes: ChartMode[] = ['1v1', '2v2', 'solo2v2']
// what a label needs, as a share of the width
const narrowestPart = { wide: 0.09, phone: 0.2 }

export type RatingHistoryProps = {
  playerId: number
  history: HistoryPoint[]
  seasonStarts: SeasonStartContract[]
  ladderSeasons: PlayerHistoryContract[]
  matches: LoadedMatches<MatchSummaryContract>
  loadedAt: string
}

// a season seen once has nothing to draw yet
function OnlyReading({ line }: { line: ChartLine }) {
  const { rating, time } = lastPoint(line.points)

  return (
    <p className="numeric mt-3 text-sm text-soft">
      <span className="mr-2.5 text-3xl leading-9 font-bold tracking-tight text-strong">{formatGrouped(rating)}</span>
      on {formatDayAndMonth(time)}. The chart starts with the next games.
    </p>
  )
}

function firstModeOf(lines: LinesByMode, modes: ChartMode[]): ChartMode {
  return modes.find((mode) => lines[mode].some(({ points }) => points.length > 1)) ?? modes[0] ?? '1v1'
}

function useLines({ history, seasonStarts, ladderSeasons }: RatingHistoryProps) {
  const lines = useMemo(() => linesByMode(history, seasonStarts, ladderSeasons), [history, seasonStarts, ladderSeasons])

  const modes = chartModes.filter((mode) => lines[mode].length > 0)
  const [pickedMode, setPickedMode] = useState<ChartMode | null>(null)
  const [seasonId, setSeasonId] = useState<string | null>(null)
  const mode = pickedMode && modes.includes(pickedMode) ? pickedMode : firstModeOf(lines, modes)
  const seasons = lines[mode]

  return {
    modes,
    mode,
    seasons,
    line: seasons.find(({ id }) => id === seasonId) ?? seasons[0],
    setMode: setPickedMode,
    setSeasonId,
  }
}

type SeasonGraphProps = {
  mode: ChartMode
  seasons: ChartLine[]
  line: ChartLine
  parts: PartsByWidth
  countMatches: (part: ChartPart) => number
  picked: ChartPart | null
  onPick: (part: ChartPart) => void
  onSelectSeason: (id: string) => void
}

function SeasonGraph({ mode, seasons, line, onSelectSeason, ...chart }: SeasonGraphProps) {
  const [pointedId, setPointedId] = useState<string | null>(null)
  const other = seasons.find(({ id }) => id === pointedId && id !== line.id) ?? null
  const hasSeasons = seasons.length > 1

  return (
    <div className="@container">
      {hasSeasons && <SeasonSelect lines={seasons} selectedId={line.id} onSelect={onSelectSeason} />}
      <div className="mt-1 flex gap-10 @max-[50rem]:gap-7">
        <div className="min-w-0 flex-1">
          {line.points.length > 1 ? <RatingChart line={line} other={other} {...chart} /> : <OnlyReading line={line} />}
        </div>
        {hasSeasons && (
          <SeasonList key={mode} lines={seasons} selected={line} onSelect={onSelectSeason} onPoint={setPointedId} />
        )}
      </div>
    </div>
  )
}

function useMatches({ playerId, ladderSeasons, matches: first }: RatingHistoryProps) {
  const listElement = useRef<HTMLUListElement>(null)
  const loadPage = (cursor: string) => getMorePlayerMatches({ data: { id: playerId, cursor } })
  const pages = useMatchPages(first, loadPage, listElement)
  const loaded = pages.list.matches

  const matches = useMemo(
    () => playerMatches(loaded, playerId, teamPartners(ladderSeasons)),
    [loaded, playerId, ladderSeasons],
  )

  return { matches, pages: pages.list.nextCursor === null ? null : pages, listElement }
}

export function RatingHistory(props: RatingHistoryProps) {
  const { modes, mode, seasons, line, setMode, setSeasonId } = useLines(props)
  const { matches, pages, listElement } = useMatches(props)
  const [picked, setPicked] = useState<{ line: ChartLine; part: ChartPart } | null>(null)
  // another season or mode has other days
  const part = picked?.line === line ? (picked?.part ?? null) : null
  const matchesOf = (days: ChartPart) => matchesInPart(matches, days, mode, line?.partner ?? null)

  const parts = useMemo(
    () => ({
      wide: partsOf(line?.points ?? [], narrowestPart.wide),
      phone: partsOf(line?.points ?? [], narrowestPart.phone),
    }),
    [line],
  )

  if (!line && matches.length === 0) {
    return null
  }

  return (
    <section aria-labelledby="rating-history">
      <MobileCollapse
        title="History"
        titleId="rating-history"
        titleClassName={sectionTitle}
        headerEnd={<HistoryControls modes={modes} mode={mode} team={line?.partner ?? null} onChange={setMode} />}
        isHeaderEndHiddenWhenClosed
      >
        {line && (
          <SeasonGraph
            mode={mode}
            seasons={seasons}
            line={line}
            parts={parts}
            countMatches={(days) => matchesOf(days).length}
            picked={part}
            onPick={(days) => setPicked(days === part ? null : { line, part: days })}
            onSelectSeason={setSeasonId}
          />
        )}
        {matches.length > 0 && (
          <MatchList
            // each list starts short
            key={part ? part.key : mode}
            matches={part ? matchesOf(part) : matchesOfMode(matches, mode)}
            part={part}
            onShowAll={() => setPicked(null)}
            pages={part ? null : pages}
            listElement={listElement}
            now={new Date(props.loadedAt)}
          />
        )}
      </MobileCollapse>
    </section>
  )
}
