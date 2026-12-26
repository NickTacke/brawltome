import type { ReactNode } from 'react'
import type { ReviewBarProps } from './ReviewBar'

// the viewer writes on the picture this way too, so it reads over any map
const lettering = 'text-white [paint-order:stroke_fill] [-webkit-text-stroke:0.24em_rgb(8_9_11/0.9)]'

const edge = 'group pointer-events-auto absolute inset-y-[22%] flex w-[13%] cursor-pointer items-center outline-none'

const word =
  'pointer-events-auto cursor-pointer text-lg leading-none font-bold underline-offset-4 hover:underline focus-visible:underline'

function Chevron({ isBack }: { isBack: boolean }) {
  const path = isBack ? 'M30 8 12 32l18 24' : 'M12 8l18 24-18 24'

  return (
    <svg
      viewBox="0 0 42 64"
      className="h-20 fill-none opacity-80 transition-[opacity,scale] duration-150 [stroke-linecap:round] [stroke-linejoin:round] group-hover:scale-115 group-hover:opacity-100 group-focus-visible:scale-115 group-focus-visible:opacity-100"
      aria-hidden
    >
      <path d={path} className="stroke-[rgb(8_9_11/0.9)] stroke-[13]" />
      <path d={path} className="stroke-white stroke-[6]" />
    </svg>
  )
}

// how far along the set is, a piece for each moment
function Progress({ index, count }: { index: number; count: number }) {
  return (
    <span className="absolute inset-x-0 top-0 flex h-1 gap-1">
      {Array.from({ length: count }, (_, place) => place).map((place) => (
        <span key={place} className={`flex-1 ${place <= index ? 'bg-white' : 'bg-ink/70'}`} />
      ))}
    </span>
  )
}

function Word({ title, onClick, children }: { title?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" title={title} onClick={onClick} className={`${word} ${lettering}`}>
      {children}
    </button>
  )
}

// the picture's own edges go back and on, and what is watched is written at its top
export function EdgeControls({ index, count, step, again, back, name, onEnd }: ReviewBarProps) {
  const hasOthers = count > 1

  return (
    <>
      {hasOthers ? <Progress index={index} count={count} /> : null}
      <div className="absolute top-6 left-6 z-10 flex flex-col items-start gap-3.5">
        <p className={`text-[1.75rem] leading-none font-extrabold ${lettering}`}>
          {name}
          {hasOthers ? <span className="ml-3 text-lg tabular-nums">{`${index + 1}/${count}`}</span> : null}
        </p>
        <div className="flex gap-5">
          <Word title="R" onClick={again}>
            Again
          </Word>
          <Word onClick={back?.go ?? onEnd}>{back ? `Back to ${back.title.toLowerCase()}` : 'Close'}</Word>
        </div>
      </div>
      {hasOthers ? (
        <>
          <button
            type="button"
            aria-label="Previous one"
            title="P"
            onClick={() => step(-1)}
            className={`${edge} left-0 justify-start pl-5`}
          >
            <Chevron isBack />
          </button>
          <button
            type="button"
            aria-label="Next one"
            title="N"
            onClick={() => step(1)}
            className={`${edge} right-0 justify-end pr-5`}
          >
            <Chevron isBack={false} />
          </button>
        </>
      ) : null}
    </>
  )
}
