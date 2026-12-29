import type { IconProps } from '@solar-icons/react'
import { BookBookmark, Chart, Cup, Gamepad, Monitor, PieChart, UsersGroupRounded } from '@solar-icons/react'
import { Link } from '@tanstack/react-router'
import type { ComponentType } from 'react'
import type { PageStage } from './page-stage'
import { stageLabels } from './page-stage'
import { RailAccountLink } from './rail/RailAccountLink'
import { RailPlayers } from './rail/RailPlayers'
import { RailTooltip } from './rail/RailTooltip'
import { useRailAccount } from './rail/use-rail-account'
import { HouseOutline } from './rail-icons'
import { socialLinks } from './social-links'

type RailIcon = ComponentType<IconProps>
type RailItem = { to: string; label: string; icon: RailIcon; exact?: boolean; stage?: PageStage }

export const railItems: RailItem[] = [
  { to: '/', label: 'Home', icon: HouseOutline, exact: true },
  { to: '/leaderboard', label: 'Leaderboards', icon: Chart },
  { to: '/stats', label: 'Statistics', icon: PieChart, stage: 'wip' },
  { to: '/matches', label: 'Matches', icon: Gamepad },
  { to: '/queue', label: 'Queue', icon: UsersGroupRounded },
  { to: '/learn', label: 'Learn', icon: BookBookmark, stage: 'wip' },
  { to: '/app', label: 'Windows app', icon: Monitor },
  { to: '/tournaments', label: 'Tournaments', icon: Cup, stage: 'soon' },
]

// some icons carry a title, and the browser would show it as a second tooltip
const iconLinkStyle =
  'group relative flex size-10 items-center justify-center rounded-control text-soft transition-colors hover:bg-white/[0.04] hover:text-text [&>svg]:pointer-events-none'

export function RailLink({ to, label, icon: Icon, exact, stage }: RailItem) {
  const labelWithStage = stage ? `${label} (${stageLabels[stage]})` : label

  return (
    <Link
      to={to}
      aria-label={labelWithStage}
      activeOptions={{ exact: exact ?? false, includeSearch: false }}
      activeProps={{ className: 'bg-white/[0.08] !text-text' }}
      className={`my-2 ${iconLinkStyle}`}
    >
      <Icon
        className={`size-6 ${stage === 'soon' ? 'opacity-60 group-hover:opacity-80' : ''}`}
        weight="Linear"
        aria-hidden="true"
      />
      <RailTooltip stage={stage}>{label}</RailTooltip>
    </Link>
  )
}

function RailSocialLinks() {
  return (
    <div className="mb-2">
      {socialLinks.map((link) => (
        <a
          key={link.label}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={link.label}
          className={`my-1 ${iconLinkStyle}`}
        >
          {link.svg}
          <RailTooltip>{link.label}</RailTooltip>
        </a>
      ))}
    </div>
  )
}

export function AppRail() {
  const account = useRailAccount()

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[3.5625rem] flex-col border-r border-line bg-rail md:flex">
      <nav className="shrink-0 px-2 py-1">
        {railItems.map((item) => (
          <RailLink key={item.to} {...item} />
        ))}
      </nav>
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto border-t border-line px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <RailPlayers account={account} />
      </div>
      <div className="shrink-0 border-t border-line px-2 py-2">
        <RailSocialLinks />
        <div className="border-t border-line pt-2 pb-1">
          <RailAccountLink account={account} />
        </div>
      </div>
    </aside>
  )
}
