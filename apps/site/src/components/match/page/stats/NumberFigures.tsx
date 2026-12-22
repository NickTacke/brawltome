import type { ReactNode } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import type { Clip } from '../clips/clip'
import { clipOfKo } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory, StoryKo } from '../match-story'
import { cardPress, markPress } from './mark-look'

type FigureProps = { isMost: boolean; word: string; className?: string; children: ReactNode }

// a number with its word beside it. the highest of the match stands out
export function Figure({ isMost, word, className = '', children }: FigureProps) {
  return (
    <span className={`flex items-baseline gap-1.5 whitespace-nowrap ${className}`}>
      <span className={`text-lg leading-none font-bold tabular-nums ${isMost ? 'text-strong' : 'text-soft'}`}>
        {children}
      </span>
      <span className="text-sm text-soft">{word}</span>
    </span>
  )
}

type OpeningsFigureProps = { clips: Clip[]; isMost: boolean; className?: string }

// how many openings a player won, which plays them from the biggest
export function OpeningsFigure({ clips, isMost, className = '' }: OpeningsFigureProps) {
  const mark = useClipMarks()

  return (
    <button
      type="button"
      disabled={clips.length === 0}
      aria-label={`Openings: ${clips.length}`}
      className={`-my-1 py-1 text-left transition-[filter] duration-100 enabled:hover:brightness-125 disabled:cursor-default ${cardPress} ${className}`}
      {...mark(clips)}
    >
      <Figure isMost={isMost} word="openings">
        {clips.length}
      </Figure>
    </button>
  )
}

type KoFaceProps = { ko: StoryKo; story: MatchStory; isTabStop: boolean }

function KoFace({ ko, story, isTabStop }: KoFaceProps) {
  const mark = useClipMarks()
  const victim = story.players.find(({ slot }) => slot === ko.victim)

  if (!victim) {
    return null
  }

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(ko.timeMs)}, KO on ${victim.name} at ${formatDamage(ko.damage)}`}
      className={`rounded-md p-0.5 ${markPress}`}
      {...mark([clipOfKo(story, ko)])}
    >
      <LegendMark player={victim} slot={victim.slot} className="size-6 rounded" isDecorative />
    </button>
  )
}

type KosFigureProps = { name: string; kos: StoryKo[]; story: MatchStory }

// the stocks a player took, as the faces of who went out
export function KosFigure({ name, kos, story }: KosFigureProps) {
  if (kos.length === 0) {
    return (
      <Figure isMost={false} word="KOs" className="flex-none">
        0
      </Figure>
    )
  }

  return (
    <span
      role="toolbar"
      tabIndex={-1}
      aria-label={`${name}, KOs: ${kos.length}`}
      onKeyDown={walkMarks}
      className="-my-1 flex flex-none items-center outline-none"
    >
      {kos.map((ko, index) => (
        <KoFace key={`${ko.victim}-${ko.timeMs}`} ko={ko} story={story} isTabStop={index === 0} />
      ))}
    </span>
  )
}
