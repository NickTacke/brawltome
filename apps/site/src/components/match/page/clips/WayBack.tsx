import { AltArrowDown, AltArrowLeft, AltArrowRight } from '@solar-icons/react'

type WayBackProps = {
  title: string
  goBack: () => void
  // which of the pressed mark's clips is on, and to the one before or after it
  index: number
  count: number
  step: (direction: -1 | 1) => void
}

const part =
  'flex h-11 cursor-pointer items-center transition-[background-color] duration-150 hover:bg-white/20 active:bg-white/10'

// it comes in once the page has scrolled up to the replay, where a reader is looking by then
const arrival =
  'transition-[opacity,translate] delay-300 duration-300 ease-out starting:translate-y-4 starting:opacity-0 motion-reduce:transition-none'

// over the foot of the picture, or over the page's end on a phone, where the picture is too small for it
export function WayBack({ title, goBack, index, count, step }: WayBackProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex aspect-video items-end justify-center pb-6">
      <div
        className={`pointer-events-auto flex shrink-0 items-center overflow-hidden rounded-md bg-primary font-bold text-primary-ink shadow-xl max-lg:fixed max-lg:bottom-4 max-lg:left-1/2 max-lg:z-30 max-lg:-translate-x-1/2 ${arrival}`}
      >
        {count > 1 ? (
          <div className="flex items-center border-r border-primary-ink/25">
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
        <button type="button" onClick={goBack} className={`${part} gap-1.5 pr-4 pl-3 whitespace-nowrap`}>
          <AltArrowDown className="size-5" aria-hidden />
          Back to {title}
        </button>
      </div>
    </div>
  )
}
