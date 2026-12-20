'use client'

import { Menu } from 'lucide-react'
import { Button } from '@/components/ui'

import { useSidebar } from './SidebarProvider'

export function MobileMenuButton() {
  const { open, isMobileOpen } = useSidebar()

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={open}
      aria-label="Open menu"
      aria-expanded={isMobileOpen}
      aria-controls={isMobileOpen ? 'mobile-menu' : undefined}
      className="md:hidden"
    >
      <Menu className="h-5 w-5" />
    </Button>
  )
}
