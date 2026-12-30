import type { ReactNode } from 'react'
import { MovingLogo } from './MovingLogo'

type LogoPanelProps = { title: string; detail?: string; children?: ReactNode }

// a page that is only one question or one answer. the top comes from the screen and not from the words, so the logo
// stays where it is when an answer takes the question's place
export function LogoPanel({ title, detail, children }: LogoPanelProps) {
  return (
    <div className="flex flex-col items-center pt-[max(0rem,calc(50svh-20rem))] text-center">
      <MovingLogo className="size-36" />
      <h1 className="mt-5 text-3xl font-bold tracking-tight text-balance text-strong">{title}</h1>
      {detail && <p className="mt-2 max-w-sm text-soft">{detail}</p>}
      {children}
    </div>
  )
}
