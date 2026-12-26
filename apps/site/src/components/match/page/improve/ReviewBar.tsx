import { AltArrowDown, AltArrowLeft, AltArrowRight, CloseCircle, Restart } from '@solar-icons/react'
import { useRef } from 'react'
import { useFocusRelease } from '../moments/use-focus-release'
import type { ReviewRun } from './ReviewControls'
import type { ControlsPlace } from './ways'

type ReviewBarProps = ReviewRun & {
  // what is being watched
  name: string
  // ends it where there is nothing to go back to
  onEnd: () => void
}

const quiet =
  'flex h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-[0.9375rem] font-semibold text-text transition-colors hover:bg-white/10 hover:text-strong'

const step =
  'flex h-11 w-36 flex-none cursor-pointer items-center justify-center gap-1.5 rounded-lg text-base font-bold transition-colors'

function Name({ name, index, count }: { name: string; index: number; count: number }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-1.5 leading-none">
      <span className="max-w-full truncate text-lg leading-none font-bold text-strong">{name}</span>
      <span className="text-sm leading-none text-soft tabular-nums">
        {index + 1} of {count}
      </span>
    </span>
  )
}

function Leave({ back, onEnd }: Pick<ReviewBarProps, 'back' | 'onEnd'>) {
  return back ? (
    <button type="button" onClick={back.go} className={quiet}>
      <AltArrowDown className="size-5 flex-none" aria-hidden />
      Back to {back.title.toLowerCase()}
    </button>
  ) : (
    <button type="button" onClick={onEnd} className={quiet}>
      <CloseCircle className="size-5 flex-none" aria-hidden />
      Close
    </button>
  )
}

// over the replay, where the result stands otherwise, while a set of moments is watched. next stays at its place
function Above({ index, count, step: go, again, back, name, onEnd }: ReviewBarProps) {
  const hasOthers = count > 1

  return (
    <div className="absolute inset-x-0 bottom-full z-10 grid h-18 grid-cols-[1fr_auto_1fr] items-center bg-raised px-4">
      <div className="flex">
        <Leave back={back} onEnd={onEnd} />
      </div>
      <div className="grid grid-cols-[9rem_16rem_9rem] items-center gap-2">
        {hasOthers ? (
          <button
            type="button"
            title="P"
            onClick={() => go(-1)}
            className={`${step} bg-white/10 text-strong hover:bg-white/[0.16]`}
          >
            <AltArrowLeft className="size-5" aria-hidden />
            Previous
          </button>
        ) : (
          <span />
        )}
        <Name name={name} index={index ?? 0} count={count} />
        {hasOthers ? (
          <button type="button" title="N" onClick={() => go(1)} className={`${step} bg-strong text-ink hover:bg-white`}>
            Next
            <AltArrowRight className="size-5" aria-hidden />
          </button>
        ) : null}
      </div>
      <div className="flex justify-end">
        <button type="button" title="R" onClick={again} className={quiet}>
          <Restart className="size-5" aria-hidden />
          Again
        </button>
      </div>
    </div>
  )
}

const side =
  'pointer-events-auto absolute top-1/2 flex h-24 w-16 -translate-y-1/2 cursor-pointer items-center justify-center rounded-xl bg-ink/80 text-strong transition-colors hover:bg-strong hover:text-ink'

// on the picture: an arrow at each side, and what is watched at its top
function OnPicture({ index, count, step: go, again, back, name, onEnd }: ReviewBarProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 aspect-video">
      {count > 1 ? (
        <>
          <button type="button" aria-label="Previous one" title="P" onClick={() => go(-1)} className={`${side} left-4`}>
            <AltArrowLeft className="size-9" aria-hidden />
          </button>
          <button type="button" aria-label="Next one" title="N" onClick={() => go(1)} className={`${side} right-4`}>
            <AltArrowRight className="size-9" aria-hidden />
          </button>
        </>
      ) : null}
      <div className="pointer-events-auto absolute top-4 left-4 flex items-center gap-2 rounded-xl bg-ink/80 p-1.5">
        <Leave back={back} onEnd={onEnd} />
        <span className="flex min-w-32 justify-center px-2">
          <Name name={name} index={index ?? 0} count={count} />
        </span>
        <button type="button" title="R" onClick={again} className={quiet}>
          <Restart className="size-5" aria-hidden />
          Again
        </button>
      </div>
    </div>
  )
}

export function ReviewBar({ place, ...bar }: ReviewBarProps & { place: ControlsPlace }) {
  const barRef = useRef<HTMLDivElement>(null)

  useFocusRelease(barRef)

  return (
    <div ref={barRef} className="contents max-lg:hidden">
      {place === 'above' ? <Above {...bar} /> : <OnPicture {...bar} />}
    </div>
  )
}
