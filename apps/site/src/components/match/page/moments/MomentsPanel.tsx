import type { SummaryPlayer } from '@brawltome/contracts'
import { useRef } from 'react'
import { smallCaps } from '../../../player/player-styles'
import { LegendMark } from '../../LegendMark'
import type { TimeStore } from '../../viewer/time-store'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { ownScroll } from '../replay/use-near-view'
import { MomentRow } from './MomentRow'
import type { MomentFilter } from './moment-progress'
import { StepBar } from './StepBar'
import { useFocusRelease } from './use-focus-release'
import { useListFollow } from './use-list-follow'
import type { MomentDrive } from './use-moment-drive'
import { useMomentProgress } from './use-moment-progress'

type MomentsPanelProps = {
  story: MatchStory
  replay: MatchReplay | null
  drive: MomentDrive
  time: TimeStore
  // the list lies on its side as cards, each with its picture
  isStrip: boolean
  // live once the replay plays, coming while it loads, none for a match that has no replay
  play: ReplayPlay
}

export type ReplayPlay = 'live' | 'coming' | 'none'

const choice =
  'flex h-7 shrink-0 cursor-pointer items-center rounded-md text-[0.8125rem] font-semibold transition-colors'

// more players than a 2v2 has leave the title no room beside the page's narrow side list, and more than a 3v3 has
// none anywhere
const mostBesideTitle = 4
const mostWithTitle = 6

function titleRoom(playerCount: number): string {
  if (playerCount <= mostBesideTitle) {
    return ''
  }

  return playerCount > mostWithTitle ? 'sr-only' : 'lg:max-xl:sr-only'
}

function choiceLook(isOn: boolean): string {
  return isOn ? 'bg-raised text-strong' : 'text-soft hover:text-strong'
}

type FilterProps = { players: SummaryPlayer[]; filter: MomentFilter; onFilter: (filter: MomentFilter) => void }

function Filters({ players, filter, onFilter }: FilterProps) {
  const room = players.length > mostBesideTitle ? 'px-1' : 'px-2'

  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        aria-pressed={filter.slot === null}
        className={`${choice} px-2 ${choiceLook(filter.slot === null)}`}
        onClick={() => onFilter({ ...filter, slot: null })}
      >
        All
      </button>
      {players.map((player) => (
        <button
          key={player.slot}
          type="button"
          aria-pressed={filter.slot === player.slot}
          aria-label={`Hits by ${player.name}`}
          title={player.name}
          className={`${choice} ${room} ${choiceLook(filter.slot === player.slot)}`}
          onClick={() => onFilter({ ...filter, slot: filter.slot === player.slot ? null : player.slot })}
        >
          <LegendMark player={player} slot={player.slot} className="size-5 rounded" isDecorative />
        </button>
      ))}
      <button
        type="button"
        aria-pressed={filter.isKosOnly}
        className={`${choice} px-2 ${choiceLook(filter.isKosOnly)}`}
        onClick={() => onFilter({ ...filter, isKosOnly: !filter.isKosOnly })}
      >
        KOs
      </button>
    </div>
  )
}

// every opening of the match in the order it happened. it follows the replay, and a click plays one
export function MomentsPanel({ story, replay, drive, time, isStrip, play }: MomentsPanelProps) {
  const panelRef = useRef<HTMLElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const progress = useMomentProgress(time, story.moments, drive)
  const isFollowing = drive.hasStarted
  const { shown, filter } = drive

  useFocusRelease(panelRef)
  useListFollow(listRef, isFollowing ? progress.index : -1)

  return (
    <section aria-label="Openings" ref={panelRef} className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 pr-3 pl-4 max-lg:h-11">
        <h2 className={`text-[0.9375rem] font-bold text-strong ${titleRoom(story.players.length)}`}>Openings</h2>
        <Filters players={story.players} filter={filter} onFilter={drive.setFilter} />
      </div>
      <div
        {...ownScroll}
        ref={listRef}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-width:thin] max-lg:flex max-lg:snap-x max-lg:gap-1 max-lg:overflow-x-auto max-lg:overflow-y-hidden max-lg:[&>*]:w-60 max-lg:[&>*]:shrink-0 max-lg:[&>*]:snap-start"
      >
        {shown.map((moment) => {
          const isCurrent = isFollowing && moment.index === progress.index

          return (
            <MomentRow
              key={moment.key}
              moment={moment}
              players={story.players}
              replay={replay}
              isCurrent={isCurrent}
              landed={isCurrent ? progress.landed : null}
              hasPicture={isStrip}
              onPlay={play === 'live' ? drive.goTo : null}
            />
          )
        })}
        {shown.length === 0 ? <p className={`px-2 py-4 text-soft ${smallCaps}`}>None</p> : null}
      </div>
      {play === 'none' ? null : (
        <StepBar story={story} drive={drive} index={isFollowing ? progress.index : -1} isLive={play === 'live'} />
      )}
    </section>
  )
}
