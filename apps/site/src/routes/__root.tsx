import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { AppRail } from '../components/AppRail'
import { appHintBootScript } from '../components/desktop-app/app-hint'
import { MobileMenu } from '../components/MobileMenu'
import { PageLoadError } from '../components/page-message/LoadError'
import { SiteFooter } from '../components/SiteFooter'
import { syncBrowserColour, themeBootScript } from '../components/theme/theme-storage'
import { useVisitCounting } from '../components/visits/use-visit-counting'
import { useWebVitals } from '../components/vitals/use-web-vitals'
import golosLatin from '../fonts/golos-text-latin.woff2?url'
import appStyles from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    scripts: [{ children: themeBootScript }, { children: appHintBootScript }],
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#1e2530' },
      { title: 'BrawlTome' },
      { name: 'description', content: 'Brawlhalla player stats, ranked leaderboards and guilds.' },
    ],
    links: [
      { rel: 'stylesheet', href: appStyles },
      {
        rel: 'preload',
        href: golosLatin,
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
      // a tab shows 16 or 32 px, where only a picture made for that size stays sharp
      { rel: 'icon', href: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      { rel: 'icon', href: '/favicon.png', type: 'image/png', sizes: '192x192' },
    ],
  }),
  // the document stays when the frame below it fails, so that page still has its styles and scripts
  shellComponent: RootDocument,
  component: RootComponent,
  errorComponent: FrameLoadError,
})

// the frame that failed is what keeps a page off the edges of the screen, so this page brings the same edges
function FrameLoadError() {
  return (
    <main className="px-6 pt-7 pb-10 md:pt-10">
      <PageLoadError />
    </main>
  )
}

function RootComponent() {
  // the boot script sets a saved theme before paint, the address bar colour can only follow once the page exists
  useEffect(() => syncBrowserColour(), [])
  useVisitCounting()
  useWebVitals()

  return (
    <>
      <AppRail />
      <MobileMenu />
      {/* clip, not hidden, so sticky columns keep working: full-width pages use 100vw, which counts the scrollbar */}
      <div className="flex min-h-dvh flex-col overflow-x-clip md:pl-[3.5625rem]">
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-7 pb-10 md:pt-10">
          <Outlet />
        </main>
        <SiteFooter />
      </div>
    </>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    // the theme boot script sets colours on this element before react hydrates
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
