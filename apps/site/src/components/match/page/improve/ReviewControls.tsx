import { AltArrowDown, AltArrowLeft, AltArrowRight, Restart } from '@solar-icons/react'
import { useRef } from 'react'
import { useFocusRelease } from '../moments/use-focus-release'

export type ReviewRun = {
  // null before the first one was played
  index: number | null
  count: number
  step: (direction: -1 | 1) => void
  again: () => void
  // where the reader came from
  back: { title: string; go: () => void } | null
}

const iconPart =
  'flex size-9 flex-none cursor-pointer items-center justify-center rounded-md text-soft transition-colors hover:bg-white/10 hover:text-strong disabled:cursor-default disabled:opacity-35 pointer-coarse:size-11'

const nextPart =
  'flex h-9 flex-none cursor-pointer items-center gap-1 rounded-md bg-strong pr-2 pl-3.5 text-sm font-bold text-ink transition-colors hover:bg-white pointer-coarse:h-11'

// which of them is on, a piece each
function Steps({ index, count }: { index: number | null; count: number }) {
  return (
    <span className="absolute inset-x-0 top-0 flex h-[3px] gap-0.5">
      {Array.from({ length: count }, (_, place) => place).map((place) => (
        <span key={place} className={`flex-1 ${index !== null && place <= index ? 'bg-strong/85' : 'bg-white/15'}`} />
      ))}
    </span>
  )
}

// steps the replay through a set of moments. it stands under the list, in line with the replay's own controls, and at the
// foot of the window where the page is narrow
export function ReviewControls({ index, count, step, again, back }: ReviewRun) {
  const barRef = useRef<HTMLDivElement>(null)
  const hasStarted = index !== null

  useFocusRelease(barRef)

  return (
    <div
      ref={barRef}
      className="relative flex h-12 flex-none items-center gap-1 border-line/50 bg-raised px-2 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:h-16 max-lg:px-3"
    >
      <Steps index={index} count={count} />
      {back ? (
        <button
          type="button"
          onClick={back.go}
          className="mr-auto flex h-9 min-w-0 cursor-pointer items-center gap-1.5 rounded-md pr-3 pl-1.5 text-sm font-semibold text-text transition-colors hover:bg-white/10 hover:text-strong pointer-coarse:h-11"
        >
          <AltArrowDown className="size-5 flex-none" aria-hidden />
          <span className="truncate">Back to {back.title.toLowerCase()}</span>
        </button>
      ) : null}
      {hasStarted ? (
        <>
          <button
            type="button"
            title="Watch it again (R)"
            aria-label="Watch it again"
            onClick={again}
            className={iconPart}
          >
            <Restart className="size-5" aria-hidden />
          </button>
          {count > 1 ? (
            <button
              type="button"
              title="Previous (P)"
              aria-label="Previous one"
              onClick={() => step(-1)}
              className={iconPart}
            >
              <AltArrowLeft className="size-5" aria-hidden />
            </button>
          ) : null}
        </>
      ) : null}
      <span className={`px-1.5 text-sm whitespace-nowrap text-soft tabular-nums ${back ? '' : 'mr-auto'}`}>
        {hasStarted ? (
          <>
            <span className="font-bold text-strong">{index + 1}</span> of {count}
          </>
        ) : (
          `${count} moments`
        )}
      </span>
      {count > 1 || !hasStarted ? (
        <button type="button" title="Next (N)" onClick={() => step(1)} className={nextPart}>
          {hasStarted ? 'Next' : 'Start'}
          <AltArrowRight className="size-5" aria-hidden />
        </button>
      ) : null}
    </div>
  )
}
