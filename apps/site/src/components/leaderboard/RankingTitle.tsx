import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

const otherRankings = {
  players: { to: '/leaderboard', label: 'Player rankings', shortLabel: 'Players' },
  guilds: { to: '/leaderboard/guilds', label: 'Guild rankings', shortLabel: 'Guilds' },
} as const

type RankingTitleProps = { title: string; other: keyof typeof otherRankings }

// the way to the other ranking is in the same corner on both pages. a phone has its menu button there
export function RankingTitle({ title, other }: RankingTitleProps) {
  const { to, label, shortLabel } = otherRankings[other]

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3 max-md:pr-12">
      <h1 className="text-[min(1.875rem,7vw)] font-bold tracking-tight text-strong sm:text-5xl">{title}</h1>
      <Link
        to={to}
        className="flex h-11 items-center gap-2 rounded-control border border-line pr-3 pl-4 font-semibold whitespace-nowrap text-strong transition-colors hover:border-soft/40 hover:bg-white/[0.04] max-sm:h-9 max-sm:pr-2 max-sm:pl-3 max-sm:text-sm"
      >
        <span className="max-sm:hidden">{label}</span>
        <span className="sm:hidden">{shortLabel}</span>
        <ChevronRight className="size-4 text-soft" aria-hidden="true" />
      </Link>
    </div>
  )
}
