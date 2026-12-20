import type { IconWeight } from '@solar-icons/react'
import { BookBookmark, Cup, Gamepad, PieChart, UsersGroupRounded } from '@solar-icons/react'
import type { ComponentPropsWithoutRef, ComponentType } from 'react'

import { HouseOutline } from './icons'

type NavIcon = ComponentType<ComponentPropsWithoutRef<'svg'> & { weight?: IconWeight }>

export interface NavItem {
  icon: NavIcon
  label: string
  href: string
  iconWeight?: IconWeight
  wip?: boolean
}

export const navItems: NavItem[] = [
  { icon: HouseOutline, label: 'Home', href: '/' },
  { icon: PieChart, label: 'Statistics', href: '/stats', wip: true },
  { icon: Gamepad, label: 'Matches', href: '/matches', wip: true },
  { icon: UsersGroupRounded, label: 'Queue', href: '/queue' },
  { icon: BookBookmark, label: 'Learn', href: '/learn', wip: true },
  { icon: Cup, label: 'Tournaments', href: '/tournaments', wip: true },
]
