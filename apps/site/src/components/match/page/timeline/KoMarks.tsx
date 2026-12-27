import type { CSSProperties, Ref } from 'react'
import { memo } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { clipOfKo } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory, StoryHit, StoryKo } from '../match-story'
import { isFall } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { FoundMoment } from '../search/search-option'
import { koPlacesOf } from './ko-places'
import { shareOf } from './timeline-place'

const tipLook =
  'pointer-events-none invisible absolute bottom-full left-1/2 z-10 mb-2.5 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-raised px-2.5 py-1.5 whitespace-nowrap opacity-0 shadow-2xl ring-1 ring-white/10 transition-[opacity,visibility] duration-100 group-hover:visible group-hover:opacity-100 group-hover:delay-[120ms] group-focus-visible:visible group-focus-visible:opacity-100 motion-reduce:transition-none'

// the move that took the stock, as a chip is drawn from
function hitOf(code: string, weapon: string | null): StoryHit {
  return { code, weapon: weapon ?? '', damage: 0, offsetMs: 0, isTrue: false }
}

type KoTipProps = { ko: StoryKo; story: MatchStory }

// what the face on the line can't say, in one line over it: who took the stock, with what, and at how much damage.
// the moment itself is a press away in the replay right above
function KoTip({ ko, story }: KoTipProps) {
  const hasFallen = isFall(ko)
  const killer = hasFallen ? undefined : story.players.find((player) => player.slot === ko.killer)

  return (
    <span className={tipLook}>
      {killer ? <LegendMark player={killer} slot={killer.slot} className="size-5 rounded" isDecorative /> : null}
      {ko.code === null || hasFallen ? null : (
        <MoveChips hits={[hitOf(ko.code, ko.weapon)]} attacker={ko.killer} look="small" />
      )}
      <span className="text-sm text-soft">
        {hasFallen ? 'SD at ' : 'KO at '}
        <span className="font-bold text-strong tabular-nums">{formatDamage(ko.damage)}</span>
      </span>
    </span>
  )
}

type KoMarkProps = { ko: StoryKo; left: string | undefined; story: MatchStory; isTabStop: boolean }

// who lost the stock, as the game shows a KO, and in grey when they fell by themselves
function KoMark({ ko, left, story, isTabStop }: KoMarkProps) {
  const mark = useClipMarks()
  const hasFallen = isFall(ko)
  const nameOf = (slot: number | null) => story.players.find((player) => player.slot === slot)?.name
  const victim = story.players.find((player) => player.slot === ko.victim)
  const byWhom = hasFallen ? ', a fall' : `, by ${nameOf(ko.killer)}`

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(ko.timeMs)}, KO: ${nameOf(ko.victim)} at ${formatDamage(ko.damage)}${byWhom}`}
      className="group pointer-events-auto absolute top-1/2 flex h-[22px] w-(--face-step) @max-[900px]:h-[17px] -translate-1/2 items-center justify-center outline-none enabled:cursor-pointer @max-[560px]:pointer-events-none"
      style={{ left }}
      {...mark([clipOfKo(story, ko)])}
    >
      {victim ? (
        <LegendMark
          player={victim}
          slot={victim.slot}
          className={`size-[18px] rounded transition-[scale] duration-100 group-[:enabled:hover]:scale-120 group-focus-visible:outline-2 group-focus-visible:outline-offset-3 group-focus-visible:outline-primary @max-[900px]:size-3.5 @max-[900px]:rounded-sm @max-[900px]:ring-[1.5px] ${hasFallen ? 'grayscale' : ''}`}
          isDecorative
        />
      ) : null}
      <KoTip ko={ko} story={story} />
    </button>
  )
}

type KoMarksProps = { story: MatchStory; found: FoundMoment[] | null; ref?: Ref<HTMLDivElement> }

// the KOs on the seek line. pointing at one says it in a line of words and a press plays it, with the line free to
// press above and below them. on a small stage they are too small for that, and the line takes the taps for them
export const KoMarks = memo(function KoMarks({ story, found, ref }: KoMarksProps) {
  // a line too short for all the faces has them closer together, on two thirds of it so they stay near their moment
  const faceStep = { '--face-step': `min(var(--face-room), 66% / ${Math.max(story.kos.length, 1)})` } as CSSProperties
  const places = koPlacesOf(story.kos.map((ko) => shareOf(ko.timeMs, story.durationMs)))
  // each stays where it is when a search takes others away
  const placed = story.kos.map((ko, index) => ({ ko, left: places[index] }))
  const shown = placed.filter(({ ko }) => !found || found.some(({ moment }) => moment.ko === ko))

  return (
    <div
      ref={ref}
      role="toolbar"
      tabIndex={-1}
      aria-label="KOs"
      onKeyDown={walkMarks}
      className="pointer-events-none absolute inset-0 outline-none [--face-room:1.4375rem] @max-[900px]:[--face-room:1.125rem]"
      style={faceStep}
    >
      {shown.map(({ ko, left }, index) => (
        <KoMark key={`${ko.victim}-${ko.timeMs}`} ko={ko} left={left} story={story} isTabStop={index === 0} />
      ))}
    </div>
  )
})
