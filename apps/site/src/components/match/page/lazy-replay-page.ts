import { lazyRouteComponent } from '@tanstack/react-router'

// a script of its own, so nobody downloads the page without asking for it
export const LazyReplayPage = lazyRouteComponent(() => import('./ReplayPage'), 'ReplayPage')
