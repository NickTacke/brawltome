import type { ReactNode } from 'react'

type PageMessageProps = {
  // only where a picture says something the words don't
  art?: ReactNode
  title: string
  detail: string
  isAnnounced?: boolean
  // what the visitor can do about it, under the message
  children?: ReactNode
}

// a page with only a message on it. it starts at a set height and grows downwards, so a line or a button that comes
// in later moves nothing above it. without a picture it starts lower, so the words stay near the middle of the screen
export function PageMessage({ art, title, detail, isAnnounced = false, children }: PageMessageProps) {
  const startStyle = art ? 'pt-[12vh] sm:pt-[19vh]' : 'pt-[18vh] sm:pt-[27vh]'

  return (
    <div className={`flex flex-col items-center text-center ${startStyle}`}>
      <div
        data-search-dim
        className="flex flex-col items-center gap-y-6"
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
