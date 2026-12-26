import { AltArrowDown, AltArrowLeft, AltArrowRight, Restart } from '@solar-icons/react'
import { useRef } from 'react'
import { useFocusRelease } from '../moments/use-focus-release'

type WayBackProps = {
  title: string
  goBack: () => void
  forget?: () => void
  name?: string
  // which of the pressed mark's clips is on, and to the one before or after it
  index: number
  count: number
  step: (direction: -1 | 1) => void
  replay: () => void
}

const part =
  'flex h-11 cursor-pointer items-center transition-[background-color] duration-150 hover:bg-white/10 active:bg-white/5'

// it comes in once the page has scrolled up to the replay, where a reader is looking by then
const arrival =
  'transition-[opacity,translate] delay-300 duration-300 ease-out starting:translate-y-4 starting:opacity-0 motion-reduce:transition-none'

// over the foot of the picture, or over the page's end on a phone, where the picture is too small for it
export function WayBack({ title, goBack, index, count, step, replay }: WayBackProps) {
  const barRef = useRef<HTMLDivElement>(null)

  useFocusRelease(barRef)

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex aspect-video items-end justify-center pb-6">
      <div
        ref={barRef}
        className={`pointer-events-auto flex shrink-0 items-center overflow-hidden rounded-md border border-line bg-raised font-bold text-strong shadow-xl max-lg:fixed max-lg:bottom-4 max-lg:left-1/2 max-lg:z-30 max-lg:-translate-x-1/2 ${arrival}`}
      >
        {count > 1 ? (
          <div className="flex items-center border-r border-line">
            <button type="button" aria-label="Previous one" onClick={() => step(-1)} className={`${part} px-3`}>
              <AltArrowLeft className="size-5" aria-hidden />
            </button>
            <span className="whitespace-nowrap tabular-nums">
              {index + 1} of {count}
            </span>
            <button type="button" aria-label="Next one" onClick={() => step(1)} className={`${part} px-3`}>
              <AltArrowRight className="size-5" aria-hidden />
            </button>
          </div>
        ) : null}
        <button
          type="button"
          aria-label="Watch it again"
          title="Watch it again (R)"
          onClick={replay}
          className={`${part} border-r border-line px-3`}
        >
          <Restart className="size-5" aria-hidden />
        </button>
        <button type="button" onClick={goBack} className={`${part} gap-1.5 pr-4 pl-3 whitespace-nowrap`}>
          <AltArrowDown className="size-5" aria-hidden />
          Back to {title}
        </button>
      </div>
    </div>
  )
}
