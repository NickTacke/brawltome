'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

import { CommandPalette } from '@/components/CommandPalette'
import { useAccount } from '@/lib/auth'
import { createPlayerShortcutNavigation, usePlayerShortcuts } from '@/lib/playerShortcuts'
import { AppSidebar } from './AppSidebar'
import { MobileMenu } from './MobileMenu'
import { MobileMenuButton } from './MobileMenuButton'

export function SidebarLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const isHome = pathname === '/'
  const { account } = useAccount()
  const { shortcuts, isLoading: shortcutsLoading, isError: shortcutsError } = usePlayerShortcuts(account?.id)
  const playerShortcuts = createPlayerShortcutNavigation(account ? (shortcuts ?? { primary: null, pins: [] }) : null)

  return (
    <>
      <CommandPalette />

      <MobileMenu
        account={account}
        playerShortcuts={playerShortcuts}
        shortcutsLoading={shortcutsLoading}
        shortcutsError={shortcutsError}
      />

      {/* h-dvh gives the h-full AppSidebar its height */}
      <div className="hidden md:block fixed left-0 top-0 z-30 h-dvh">
        <AppSidebar
          account={account}
          playerShortcuts={playerShortcuts}
          shortcutsLoading={shortcutsLoading}
          shortcutsError={shortcutsError}
        />
      </div>

      {/* 57px is the fixed sidebar's width from md up */}
      <div className="md:pl-[57px]">
        <div className={isHome ? 'flex pl-5 pt-5 md:hidden' : 'mx-auto flex max-w-6xl px-6 pt-5 md:hidden'}>
          <MobileMenuButton />
        </div>
        {isHome ? (
          children
        ) : (
          <main className="min-h-screen">
            <div className="mx-auto max-w-6xl px-6 pt-4 pb-6 sm:pt-6 md:pt-10">{children}</div>
          </main>
        )}
      </div>
    </>
  )
}
