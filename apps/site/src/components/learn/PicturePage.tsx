import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

type PicturePageProps = {
  // where it is in Learn
  crumb: ReactNode
  title: ReactNode
  line: ReactNode
  children: ReactNode
}

export const crumbLink = 'transition-colors hover:text-text'

// a page with one picture, as wide as the window's height has room for with what stands over and under it
export function PicturePage({ crumb, title, line, children }: PicturePageProps) {
  return (
    <div className="mx-auto max-w-[max(24rem,calc((100dvh-18.5rem)*16/9))]">
      <nav aria-label="Where this is" className="flex gap-2 pr-11 text-sm text-soft md:pr-0">
        <Link to="/learn" className={crumbLink}>
          Learn
        </Link>
        <span aria-hidden="true">/</span>
        {crumb}
      </nav>
      <div className="mt-1.5 mb-4 flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-strong">{title}</h1>
        <p className="text-soft">{line}</p>
      </div>
      {children}
    </div>
  )
}
