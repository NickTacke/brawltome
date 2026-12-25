import type { SummaryPlayer } from '@brawltome/contracts'
import type { RefObject } from 'react'
import { useImperativeHandle, useMemo, useRef } from 'react'
import { smallCaps } from '../../../player/player-styles'
import { LegendMark } from '../../LegendMark'
import type { TimeStore } from '../../viewer/time-store'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { ownScroll } from '../replay/use-near-view'
import type { MatchOptions } from '../search/match-options'
import { matchOptionsOf } from '../search/match-options'
import { SearchField } from '../search/SearchField'
import { hitTestOf, isPicked, toggled } from '../search/search-option'
import { useSearchMenu } from '../search/use-search-menu'
import { MomentRow } from './MomentRow'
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
  // opens the search, for its key
  searchRef: RefObject<(() => void) | null>
}

export type ReplayPlay = 'live' | 'coming' | 'none'

const choice =
  'flex h-7 shrink-0 cursor-pointer items-center rounded-md text-[0.8125rem] font-semibold transition-colors'

function choiceLook(isOn: boolean): string {
  return isOn ? 'bg-raised text-strong' : 'text-soft hover:text-strong'
}

type FilterProps = { options: MatchOptions; players: SummaryPlayer[]; drive: MomentDrive }

// who landed the hits, and whether they took a stock
function Filters({ options, players, drive }: FilterProps) {
  const { picks, setPicks } = drive
  const knockouts = options.result.find(({ key }) => key === 'ko')

  return (
    <div className="mt-1 flex h-8 items-center gap-0.5 sm:max-lg:mt-0 sm:max-lg:flex-1">
      {options.by.map((option) => {
        const player = players.find(({ slot }) => slot === option.slot)

        return (
          <button
            key={option.key}
            type="button"
            aria-pressed={isPicked(picks, option)}
            aria-label={`Hits by ${option.label}`}
            title={option.label}
            className={`${choice} px-1 ${choiceLook(isPicked(picks, option))}`}
            onClick={() => setPicks(toggled(picks, option))}
          >
            {player ? <LegendMark player={player} slot={player.slot} className="size-5 rounded" isDecorative /> : null}
          </button>
        )
      })}
      {knockouts ? (
        <button
          type="button"
          aria-pressed={isPicked(picks, knockouts)}
          className={`${choice} ml-auto px-2 ${choiceLook(isPicked(picks, knockouts))}`}
          onClick={() => setPicks(toggled(picks, knockouts))}
        >
          KOs
        </button>
      ) : null}
    </div>
  )
}

function Counter({ place, count }: { place: number; count: number }) {
  return (
    <span className="shrink-0 text-[0.8125rem] leading-none font-semibold text-strong tabular-nums">
      {place >= 0 ? place + 1 : '–'}
      <span className="font-normal text-soft"> / {count}</span>
    </span>
  )
}

function NoOpenings({ onClear }: { onClear: () => void }) {
  return (
    <div className="px-2 py-4 text-soft">
      <p className={smallCaps}>No openings</p>
      <button
        type="button"
        onClick={onClear}
        className="mt-1 cursor-pointer text-[0.8125rem] font-semibold hover:text-strong"
      >
        Clear
      </button>
    </div>
  )
}

// every opening of the match in the order it happened. it follows the replay, and a click plays one
export function MomentsPanel({ story, replay, drive, time, isStrip, play, searchRef }: MomentsPanelProps) {
  const panelRef = useRef<HTMLElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const progress = useMomentProgress(time, story.moments, drive)
  const isFollowing = drive.hasStarted
  const { shown, picks, setPicks } = drive
  const { moments, players } = story
  const options = useMemo(() => matchOptionsOf(story), [story])
  const search = useSearchMenu({ options, moments, picks, onPicks: setPicks })
  const isHit = hitTestOf(picks)
  const areBeginningsShown = isStrip || picks.some(({ group }) => group === 'began')
  // with something picked, the last one of the list the replay has been through
  const place = isFollowing ? shown.findLastIndex((moment) => moment.index <= progress.index) : -1

  useImperativeHandle(searchRef, () => () => search.inputRef.current?.focus())
  useFocusRelease(panelRef)
  useListFollow(listRef, isFollowing ? progress.index : -1)

  return (
    <section aria-label="Openings" ref={panelRef} className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 px-2 pt-2 pb-1 sm:max-lg:flex sm:max-lg:items-center sm:max-lg:gap-3">
        <div className="flex sm:max-lg:w-[26rem]">
          <SearchField
            search={search}
            players={players}
            picks={picks}
            onPicks={setPicks}
            counter={play === 'none' ? null : <Counter place={place} count={shown.length} />}
          />
        </div>
        <Filters options={options} players={players} drive={drive} />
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
              players={players}
              replay={replay}
              isCurrent={isCurrent}
              landed={isCurrent ? progress.landed : null}
              hasPicture={isStrip}
              hasBeginning={areBeginningsShown || (isCurrent && drive.opened === moment.index)}
              isHit={isHit}
              onPlay={play === 'live' ? drive.goTo : null}
            />
          )
        })}
        {shown.length === 0 ? <NoOpenings onClear={() => setPicks([])} /> : null}
      </div>
    </section>
  )
}
