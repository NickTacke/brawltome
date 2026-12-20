'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { createContext, useCallback, useContext, useState } from 'react'

interface SidebarContextValue {
  isMobileOpen: boolean
  open: () => void
  close: () => void
}

const SidebarContext = createContext<SidebarContextValue | null>(null)

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const pathname = usePathname()
  const [menuPathname, setMenuPathname] = useState(pathname)

  // a route change closes the mobile menu, so individual nav triggers don't each have to call close()
  if (pathname !== menuPathname) {
    setMenuPathname(pathname)
    setIsMobileOpen(false)
  }

  const open = useCallback(() => setIsMobileOpen(true), [])
  const close = useCallback(() => setIsMobileOpen(false), [])

  return <SidebarContext value={{ isMobileOpen, open, close }}>{children}</SidebarContext>
}

export function useSidebar() {
  const ctx = useContext(SidebarContext)

  if (!ctx) {
    throw new Error('useSidebar must be used within SidebarProvider')
  }

  return ctx
}
