import { createFileRoute } from '@tanstack/react-router'
import { useEffect } from 'react'
import { endAppHint } from '../components/desktop-app/app-hint'
import { DesktopAppPage } from '../components/desktop-app/DesktopAppPage'

export const Route = createFileRoute('/app')({
  head: () => ({
    meta: [
      { title: 'Windows app | BrawlTome' },
      {
        name: 'description',
        content: "See your opponent's Elo, peak and win rate in Brawlhalla while the match loads.",
      },
    ],
  }),
  component: AppRoute,
})

function AppRoute() {
  useEffect(endAppHint, [])

  return <DesktopAppPage />
}
