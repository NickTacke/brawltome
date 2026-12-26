import { AltArrowDown, AltArrowLeft, AltArrowRight, CloseCircle, Restart } from '@solar-icons/react'
import type { ReviewBarProps } from './ReviewBar'

const iconPart =
  'flex size-11 flex-none cursor-pointer items-center justify-center rounded-lg text-text transition-colors hover:bg-white/10 hover:text-strong'

function Leave({ back, onEnd }: Pick<ReviewBarProps, 'back' | 'onEnd'>) {
  const name = back ? `Back to ${back.title.toLowerCase()}` : 'Close'
  const Icon = back ? AltArrowDown : CloseCircle

  return (
    <button type="button" aria-label={name} title={name} onClick={back?.go ?? onEnd} className={iconPart}>
      <Icon className="size-6" aria-hidden />
    </button>
  )
}

// one bar low on the picture, over the replay's own controls. it steps aside while the match runs,
// but not from under the pointer, so next can be pressed again and again
export function DockControls({ index, count, step, again, back, name, onEnd, isAway }: ReviewBarProps) {
  const hasOthers = count > 1

  return (
    <div
      className={`absolute bottom-5 left-1/2 group-has-[.btv-inputs]/stage:bottom-24 group-has-[.btv-menu-panel]/stage:invisible flex -translate-x-1/2 items-center gap-1 pointer-events-auto rounded-xl bg-raised p-1.5 transition-opacity duration-150 hover:opacity-100 has-focus-visible:opacity-100 ${isAway ? 'opacity-0 pointer-coarse:pointer-events-none' : ''}`}
    >
      <Leave back={back} onEnd={onEnd} />
      <span className="flex w-56 flex-col items-center gap-1.5 leading-none">
        <span className="max-w-full truncate text-[1.0625rem] leading-none font-bold text-strong">{name}</span>
        {hasOthers ? (
          <span className="text-sm leading-none text-soft tabular-nums">
            {index + 1} of {count}
          </span>
        ) : null}
      </span>
      <button type="button" aria-label="Watch it again" title="R" onClick={again} className={iconPart}>
        <Restart className="size-6" aria-hidden />
      </button>
      {hasOthers ? (
        <>
          <button type="button" aria-label="Previous one" title="P" onClick={() => step(-1)} className={iconPart}>
            <AltArrowLeft className="size-6" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Next one"
            title="N"
            onClick={() => step(1)}
            className="ml-1 flex h-11 flex-none cursor-pointer items-center gap-1.5 rounded-lg bg-strong pr-4 pl-6 text-base font-bold text-ink transition-colors hover:bg-white"
          >
            Next
            <AltArrowRight className="size-5" aria-hidden />
          </button>
        </>
      ) : null}
    </div>
  )
}
