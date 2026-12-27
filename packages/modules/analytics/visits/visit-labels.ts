import type { analyticsDevices } from '@brawltome/telemetry/analytics-labels'
import { analyticsRoutes } from '@brawltome/telemetry/analytics-labels'

type AnalyticsRoute = (typeof analyticsRoutes)[number]
type AnalyticsDevice = (typeof analyticsDevices)[number]
type ViewportBucket = '<640' | '640-1024' | '1024-1440' | '>1440'

type RouteWithId = Extract<AnalyticsRoute, `${string}[id]`>

// a record, so a label without its pattern doesn't build
const routesWithId: Record<RouteWithId, RegExp> = {
  '/player/[id]': /^\/player\/\d+$/,
  '/guild/[id]': /^\/guild\/\d+$/,
  '/clan/[id]': /^\/clan\/\d+$/,
  '/match/[id]': /^\/match\/[\da-f-]{36}$/i,
}

function hasId(route: AnalyticsRoute): route is RouteWithId {
  return route.endsWith('[id]')
}

function routeWithIdOf(path: string): RouteWithId | undefined {
  return analyticsRoutes.filter(hasId).find((route) => routesWithId[route].test(path))
}

function isAnalyticsRoute(path: string): path is AnalyticsRoute {
  return analyticsRoutes.some((route) => route === path)
}

// so ids never become metric labels
export function routeOf(path: string): AnalyticsRoute {
  const trimmed = path.length > 1 ? path.replace(/\/+$/, '') : path

  if (isAnalyticsRoute(trimmed) && !hasId(trimmed)) {
    return trimmed
  }

  return routeWithIdOf(trimmed) ?? 'other'
}

export function deviceOf(viewportWidth: number): AnalyticsDevice {
  if (viewportWidth < 640) {
    return 'mobile'
  }

  if (viewportWidth < 1024) {
    return 'tablet'
  }

  return 'desktop'
}

export function viewportBucketOf(viewportWidth: number): ViewportBucket {
  if (viewportWidth < 640) {
    return '<640'
  }

  if (viewportWidth < 1024) {
    return '640-1024'
  }

  if (viewportWidth <= 1440) {
    return '1024-1440'
  }

  return '>1440'
}
