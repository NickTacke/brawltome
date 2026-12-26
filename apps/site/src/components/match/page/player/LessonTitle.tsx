import { WeaponIcon } from '../../WeaponIcon'
import type { Lesson } from './lessons'

// the move it is about and what became of it
export function LessonTitle({ lesson, iconSize = 'size-6' }: { lesson: Lesson; iconSize?: string }) {
  const { hit, title } = lesson

  if (lesson.key === 'enemy-move' && hit) {
    return (
      <span className="flex min-w-0 items-center gap-2 leading-tight font-bold text-strong">
        <span className="whitespace-nowrap">Hit most by</span>
        <WeaponIcon weapon={hit.weapon} className={iconSize} />
        {hit.code}
      </span>
    )
  }

  return (
    <span className="flex min-w-0 items-center gap-2 leading-tight font-bold text-strong">
      {hit?.weapon ? <WeaponIcon weapon={hit.weapon} className={iconSize} /> : null}
      <span>{hit ? `${hit.code} ${title}` : title}</span>
    </span>
  )
}
