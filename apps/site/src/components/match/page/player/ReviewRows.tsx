import type { ReactNode } from 'react'

// one line of a review: how often, and what. the open one also shows what it cost and is the one the pictures are of
export type ReviewRow = {
  key: string
  count: number
  // shown in place of the count, for a row that is about one time
  figure?: ReactNode
  title: ReactNode
  // read out in place of a title made of chips
  spoken: string
  detail: ReactNode
  // what it came to, at the end of a closed row
  aside: string | null
}

type ReviewRowsProps = { rows: ReviewRow[]; openKey: string; onOpen: (key: string) => void }

const press =
  'cursor-pointer rounded-md transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

function Figure({ isOpen, children }: { isOpen: boolean; children: ReactNode }) {
  const size = isOpen ? 'text-5xl tracking-tight text-strong max-lg:text-4xl' : 'text-2xl tracking-tight text-soft'

  return (
    <span className={`w-[4.5rem] shrink-0 text-right leading-none font-bold tabular-nums max-lg:w-14 ${size}`}>
      {children}
    </span>
  )
}

function Times({ count }: { count: number }) {
  return (
    <>
      {count}
      <span className="ml-px text-[0.6em] font-semibold text-soft">×</span>
    </>
  )
}

// the costliest or the best first, one of them open
export function ReviewRows({ rows, openKey, onOpen }: ReviewRowsProps) {
  return (
    <div className="-mx-3 grid content-start gap-y-1">
      {rows.map(({ key, count, figure, title, spoken, detail, aside }) => {
        const isOpen = key === openKey

        return (
          <button
            key={key}
            type="button"
            aria-pressed={isOpen}
            aria-label={`${spoken}, ${count === 1 ? 'once' : `${count} times`}${aside === null ? '' : `, ${aside} damage`}`}
            onClick={() => onOpen(key)}
            className={`flex w-full gap-4 px-3 text-left ${press} ${isOpen ? 'items-start bg-raised py-4' : 'h-12 items-center hover:bg-white/[0.04]'}`}
          >
            <Figure isOpen={isOpen}>{figure ?? <Times count={count} />}</Figure>
            <span className="min-w-0 flex-1">
              <span
                className={`block truncate font-bold ${isOpen ? 'text-2xl leading-8 tracking-tight text-strong max-lg:text-xl' : 'text-lg text-text'}`}
              >
                {title}
              </span>
              {isOpen ? detail : null}
            </span>
            {isOpen || aside === null ? null : <span className="shrink-0 text-soft tabular-nums">{aside}</span>}
          </button>
        )
      })}
    </div>
  )
}
