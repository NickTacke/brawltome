import { use } from 'react'
import { formatDamage, momentClock } from '../../match-format'
import type { Clip } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import { PointedContext } from '../clips/use-pointing'
import { MatchLine } from '../film/MatchLine'
import { ScreenButton, ScreenPicture, useScreen } from '../film/Screen'
import { usePointedFilm } from '../film/use-pointed-film'
import type { MatchStory, StoryHit, StoryMoment } from '../match-story'
import { isFall, saidHitsOf } from '../match-story'
import { KoDamage } from '../moments/KoDamage'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import { StillsContext } from '../replay/stills'

function spokenMoment(moment: StoryMoment, hits: StoryHit[], caption: string): string {
  const { startMs, damage, ko } = moment

  if (ko && isFall(ko)) {
    return `${momentClock(startMs)}, fell out at ${formatDamage(ko.damage)}`
  }

  const parts = [momentClock(startMs), caption, hits.map(({ code }) => code).join(', ')]

  if (damage > 0) {
    parts.push(`${formatDamage(damage)} damage`)
  }

  if (ko) {
    parts.push(`KO at ${formatDamage(ko.damage)}`)
  }

  return parts.filter(Boolean).join(', ')
}

// how many of the hits as they are written have landed, when the clip counts them another way
export function saidLanded(landed: number, clipHits: number, saidHits: number): number {
  return landed >= clipHits ? saidHits : Math.min(landed, saidHits)
}

type TimeProps = {
  moment: StoryMoment
  clips: Clip[]
  index: number
  caption: string
  // it is the one on the screen
  isOn: boolean
  // how many of its clip's hits have landed on the screen; null while it stands still
  landed: number | null
}

// one time it happened, as a line to point at: what it cost, with which moves, what led to it and when
function Time({ moment, clips, index, caption, isOn, landed }: TimeProps) {
  const mark = useClipMarks('screen')
  const clip = clips[index]
  const { attacker, startMs, damage, ko } = moment
  const hits = saidHitsOf(moment)

  return (
    <button
      type="button"
      tabIndex={index === 0 ? 0 : -1}
      aria-label={spokenMoment(moment, hits, caption)}
      aria-current={isOn}
      className="grid min-w-0 scroll-mt-[calc(52vh+8rem)] max-lg:scroll-mt-[calc(40vh+8rem)] cursor-pointer gap-y-1 rounded-md px-3 py-2.5 text-left outline-none hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-primary aria-[current=true]:bg-white/[0.09]"
      {...mark(clip ? [clip] : [], { clips, index })}
    >
      <span className="flex items-center gap-2.5">
        {moment.hits.length > 0 ? (
          <span className="text-xl leading-6 font-bold tracking-tight text-strong tabular-nums">
            {formatDamage(damage)}
          </span>
        ) : null}
        <span className="min-w-0 flex-1">
          <MoveChips
            hits={hits}
            attacker={attacker}
            landed={landed === null || !clip ? null : saidLanded(landed, clip.hits.length, hits.length)}
            look="small"
          />
        </span>
        {ko ? <KoDamage koDamage={ko.damage} lineHeight="h-6 leading-6" /> : null}
      </span>
      <span className="flex justify-between gap-3 text-sm text-soft">
        <span className="truncate">{caption}</span>
        <span className="tabular-nums">{momentClock(startMs)}</span>
      </span>
    </button>
  )
}

// where the times are more than the window holds, the picture stays under the bar of players and they go by under it.
// it is as wide as the lines, which reach past the picture on both sides, so none shows beside it on its way
const screenHold = 'sticky top-[4.25rem] z-10 -mx-3 bg-raised px-3 max-lg:top-[3.875rem] max-lg:bg-ink'

// about half the window, and never so high that a low window has no room left for three rows of times under it
const pictureCap = 'max-h-[min(52vh,calc(100vh-26rem))] max-lg:max-h-[40vh]'

export type PaneTime = { moment: StoryMoment; clip: Clip; caption: string }

type TimesProps = {
  times: PaneTime[]
  clips: Clip[]
  // the one on the screen, and how many of its hits have landed there
  on: Clip | null
  landed: number | null
}

function Times({ times, clips, on, landed }: TimesProps) {
  return (
    <div className="-mx-3 grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-1 gap-y-0.5">
      {times.map(({ moment, clip, caption }, index) => (
        <Time
          key={moment.key}
          moment={moment}
          clips={clips}
          index={index}
          caption={caption}
          isOn={clip === on}
          landed={clip === on ? landed : null}
        />
      ))}
    </div>
  )
}

type FindingPaneProps = { times: PaneTime[]; clips: Clip[]; story: MatchStory; replay: MatchReplay | null }

// every time a finding happened, under a screen that plays the one pointed at. a match that can't be drawn has the
// times alone
export function FindingPane({ times, clips, story, replay }: FindingPaneProps) {
  const { canDraw } = use(StillsContext)
  const [first] = clips

  return (
    <div className="mt-5 grid gap-y-1">
      {replay && canDraw && first ? (
        <ScreenedTimes times={times} clips={clips} story={story} replay={replay} rest={first} />
      ) : (
        <Times times={times} clips={clips} on={null} landed={null} />
      )}
    </div>
  )
}

type ScreenedTimesProps = FindingPaneProps & {
  replay: MatchReplay
  // what the screen shows before anything is pointed at
  rest: Clip
}

// the picture first and large, every time as a line under it: the pointer goes over the lines and the eye stays on
// the picture
function ScreenedTimes({ times, clips, story, replay, rest }: ScreenedTimesProps) {
  const { pointed } = use(PointedContext)
  const pointedFirst = pointed?.place === 'screen' ? pointed.clips[0] : undefined
  const pointedClips = pointed && pointedFirst && clips.includes(pointedFirst) ? pointed.clips : null
  const film = usePointedFilm(pointedClips, replay)
  const screen = useScreen(film, pointedClips, rest, replay)

  return (
    <>
      <ScreenButton screen={screen} place="screen" set={clips} className={screenHold} isTabStop={false}>
        <ScreenPicture screen={screen} label="The moment" className={`aspect-video w-full ${pictureCap}`} />
        <MatchLine clips={clips} on={screen.on} durationMs={story.durationMs} />
      </ScreenButton>
      <Times times={times} clips={clips} on={screen.on} landed={film.isWhole ? film.landed : null} />
    </>
  )
}
