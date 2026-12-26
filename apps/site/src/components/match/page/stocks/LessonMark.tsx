import { Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { useClipMarks } from '../clips/clip-marks'
import { LessonTitle } from '../player/LessonTitle'
import type { Lesson } from '../player/lessons'
import { lessonName } from '../player/lessons'
import type { MomentClips } from './moment-clips'
import { clipsOfMoments } from './moment-clips'

type LessonMarkProps = {
  lesson: Lesson
  clips: MomentClips
  isOn: boolean
  onPoint: (key: string | null) => void
  onPin: () => void
}

// pointing at it lights its times up in the bars, and a press keeps them lit
export function LessonMark({ lesson, clips, isOn, onPoint, onPin }: LessonMarkProps) {
  const mark = useClipMarks('page')
  const own = useMemo(() => clipsOfMoments(clips, lesson.moments), [clips, lesson])

  return (
    <div
      data-set={lessonName(lesson)}
      className={`flex min-w-0 items-center gap-5 rounded-lg pr-4 transition-colors ${isOn ? 'bg-raised' : 'bg-white/[0.04] hover:bg-white/[0.07]'}`}
      onPointerEnter={() => onPoint(lesson.key)}
      onPointerLeave={() => onPoint(null)}
    >
      <button
        type="button"
        aria-pressed={isOn}
        onClick={onPin}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 py-3.5 pl-4 text-left"
      >
        <span className="numeric min-w-9 text-[2rem] leading-none font-bold tracking-tight text-strong">
          {lesson.times}×
        </span>
        <span className="min-w-0 text-[1.0625rem]">
          <LessonTitle lesson={lesson} iconSize="size-5" />
          <span className="mt-1 block text-sm leading-tight text-soft">{lesson.detail}</span>
        </span>
      </button>
      {lesson.practice ? (
        <Link
          to="/learn"
          search={{ do: lesson.practice }}
          className="text-sm font-semibold text-soft underline decoration-white/25 max-sm:hidden underline-offset-4 hover:text-strong"
        >
          Practice
        </Link>
      ) : null}
      <button
        type="button"
        className="h-9 cursor-pointer rounded-md bg-white/10 px-3.5 text-sm font-bold text-strong transition-colors enabled:hover:bg-white/[0.18] disabled:opacity-40"
        {...mark(own)}
      >
        Watch
      </button>
    </div>
  )
}
