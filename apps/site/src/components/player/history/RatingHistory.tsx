import type { MatchSummaryContract, PlayerHistoryContract, SeasonStartContract } from '@brawltome/contracts'
import { useMemo, useRef, useState } from 'react'
import { getMorePlayerMatches } from '../../../server/players'
import { useMatchPages } from '../../matches/list/use-match-pages'
import type { MatchList as LoadedMatches } from '../../matches/matches-model'
import { MobileCollapse } from '../MobileCollapse'
import type { HistoryPoint } from '../rating-seasons'
import type { ChartLine, ChartMode, LinesByMode } from './chart-lines'
import { hasGraph, linesByMode, shownTeam } from './chart-lines'
import type { ChartPart } from './chart-parts'
import type { PartsByWidth } from './chart-widths'
import { partLike, partsByWidth } from './chart-widths'
import { HistoryControls } from './HistoryControls'
import { MatchList } from './MatchList'
import { hasPlayedMode, matchesInPart, matchesOfMode, playerMatches, teamPartners } from './player-matches'
import { RatingChart } from './RatingChart'
import { SeasonList, SeasonStrip } from './SeasonList'
import { SeasonOverview } from './SeasonOverview'

const sectionTitle = 'flex h-9 items-center text-xl font-bold text-strong'
const chartModes: ChartMode[] = ['1v1', '2v2', 'solo2v2']

export type RatingHistoryProps = {
  playerId: number
  history: HistoryPoint[]
  seasonStarts: SeasonStartContract[]
  ladderSeasons: PlayerHistoryContract[]
  matches: LoadedMatches<MatchSummaryContract>
  loadedAt: string
}

function firstModeOf(lines: LinesByMode, modes: ChartMode[]): ChartMode {
  return modes.find((mode) => lines[mode].some(hasGraph)) ?? modes[0] ?? '1v1'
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
    line: seasons.find((season) => season.id === seasonId && hasGraph(season)) ?? seasons.find(hasGraph) ?? seasons[0],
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
  isCountOpen: boolean
  hasMatches: boolean
  picked: ChartPart | null
  onPick: (part: ChartPart) => void
  onSelectSeason: (id: string) => void
}

function SeasonGraph({ mode, seasons, line, onSelectSeason, ...chart }: SeasonGraphProps) {
  const [pointed, setPointed] = useState<{ mode: ChartMode; id: string } | null>(null)

  if (!hasGraph(line)) {
    return <SeasonStrip lines={seasons} />
  }

  const pointedId = pointed?.mode === mode ? pointed.id : null
  const other = seasons.find((season) => season.id === pointedId && season.id !== line.id) ?? null

  return (
    <div className="@container">
      <div className="mt-1 flex gap-10 @max-[50rem]:gap-7 @max-[36rem]:flex-col @max-[36rem]:gap-2">
        <div className="min-w-0 flex-1">
          <SeasonOverview line={line} />
          <RatingChart line={line} other={other} {...chart} />
        </div>
        {seasons.length > 1 && (
          <SeasonList
            key={mode}
            lines={seasons}
            selected={line}
            isPointing={pointedId !== null}
            onSelect={onSelectSeason}
            onPoint={(id) => setPointed(id === null ? null : { mode, id })}
          />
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
  const [picked, setPicked] = useState<{ mode: ChartMode; seasonId: string; part: ChartPart } | null>(null)
  const parts = useMemo(() => partsByWidth(line?.points ?? []), [line])
  // another season or mode has other days
  const isPickedHere = picked?.mode === mode && picked.seasonId === line?.id
  const part = picked && isPickedHere ? partLike(parts, picked.part) : null
  const newestCount = props.matches.matches.length
  const matchesOf = (days: ChartPart) => matchesInPart(matches, days, mode, line?.partner ?? null)

  if (!line && matches.length === 0) {
    return null
  }

  return (
    <section aria-labelledby="rating-history">
      <MobileCollapse
        title="History"
        titleId="rating-history"
        titleClassName={sectionTitle}
        headerEnd={
          <HistoryControls modes={modes} mode={mode} team={line ? shownTeam(line, seasons) : null} onChange={setMode} />
        }
        isHeaderEndHiddenWhenClosed
      >
        {line && (
          <SeasonGraph
            mode={mode}
            seasons={seasons}
            line={line}
            parts={parts}
            countMatches={(days) => matchesOf(days).length}
            isCountOpen={pages !== null}
            hasMatches={matches.length > 0}
            picked={part}
            // by its key, as each width of the graph has its own parts
            onPick={(days) => setPicked(days.key === part?.key ? null : { mode, seasonId: line.id, part: days })}
            onSelectSeason={setSeasonId}
          />
        )}
        {matches.length > 0 && (
          <MatchList
            // each list starts short
            key={part ? part.key : mode}
            matches={part ? matchesOf(part) : matchesOfMode(matches, mode, newestCount)}
            isOfAllModes={!part && !hasPlayedMode(matches, mode, newestCount)}
            part={part}
            onShowAll={() => setPicked(null)}
            pages={pages}
            listElement={listElement}
            now={new Date(props.loadedAt)}
          />
        )}
      </MobileCollapse>
    </section>
  )
}
