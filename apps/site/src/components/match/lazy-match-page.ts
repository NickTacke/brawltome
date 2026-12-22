import { lazyRouteComponent } from '@tanstack/react-router'

// the page before the replay page. a script of its own, so nobody downloads it without asking for it
export const LazyMatchPage = lazyRouteComponent(() => import('./MatchPage'), 'MatchPage')
