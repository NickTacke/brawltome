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
  'flex h-9 cursor-pointer items-center transition-[background-color] duration-150 hover:bg-white/[0.08] active:bg-white/[0.04] max-lg:h-11'

// beside the match's facts on a wide screen, over the page's end on a phone, where the replay is above it
export function WayBack({ title, goBack, index, count, step }: WayBackProps) {
  return (
    <div className="flex shrink-0 items-center overflow-hidden rounded-md bg-raised text-sm font-semibold text-strong max-lg:fixed max-lg:bottom-4 max-lg:left-1/2 max-lg:z-30 max-lg:-translate-x-1/2 max-lg:shadow-xl">
      {count > 1 ? (
        <div className="flex items-center border-r border-line">
          <button type="button" aria-label="Previous one" onClick={() => step(-1)} className={`${part} px-2.5`}>
            <AltArrowLeft className="size-4" aria-hidden />
          </button>
          <span className="whitespace-nowrap tabular-nums">
            {index + 1} of {count}
          </span>
          <button type="button" aria-label="Next one" onClick={() => step(1)} className={`${part} px-2.5`}>
            <AltArrowRight className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
      <button type="button" onClick={goBack} className={`${part} gap-1.5 pr-3.5 pl-2.5 whitespace-nowrap`}>
        <AltArrowDown className="size-5" aria-hidden />
        <span>
          Back
          {/* the names beside it need the room more */}
          <span className="lg:@max-[44rem]:sr-only"> to {title}</span>
        </span>
      </button>
    </div>
  )
}
