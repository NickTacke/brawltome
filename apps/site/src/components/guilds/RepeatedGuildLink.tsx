import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { aboveRowLinkStyle } from '../table-styles'

type RepeatedGuildLinkProps = { guildId: number; children: ReactNode }

// for what has a note of its own over the row's link: it opens the guild too. the name is the same link, once is
// enough for a keyboard and a screen reader
export function RepeatedGuildLink({ guildId, children }: RepeatedGuildLinkProps) {
  return (
    <Link
      to="/guild/$id"
      params={{ id: String(guildId) }}
      preload={false}
      tabIndex={-1}
      aria-hidden="true"
      className={aboveRowLinkStyle}
    >
      {children}
    </Link>
  )
}
