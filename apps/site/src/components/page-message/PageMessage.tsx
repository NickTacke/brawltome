import type { ReactNode } from 'react'

type PageMessageProps = {
  art: ReactNode
  title: string
  detail: string
  isAnnounced?: boolean
  // what the visitor can do about it, under the message
  children?: ReactNode
}

// a page with only a picture and a message on it. it starts at a set height and grows downwards, so a line or a
// button that comes in later moves nothing above it
export function PageMessage({ art, title, detail, isAnnounced = false, children }: PageMessageProps) {
  return (
    <div className="flex flex-col items-center gap-y-6 pt-[5vh] text-center sm:pt-[7vh]">
      <div
        data-search-dim
        className="flex w-full flex-col items-center gap-y-6"
        aria-live={isAnnounced ? 'polite' : undefined}
      >
        {art}
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-balance text-strong sm:text-5xl">{title}</h1>
          <p className="mt-4 max-w-2xl text-lg text-pretty text-soft sm:text-xl">{detail}</p>
        </div>
      </div>
      {children}
    </div>
  )
}
