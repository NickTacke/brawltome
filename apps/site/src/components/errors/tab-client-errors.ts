import { countSiteEvent } from '../../server/visits'
import { tabVisitIdOrNull } from '../visits/tab-visit-id'
import { createClientErrorReporter } from './client-error-reporter'
import { createMissingFileReload } from './missing-file-reload'

const reloadTimesKey = 'brawltome:missing-file-reloads'

// one per tab, so every kind of error counts towards the same limit. it touches nothing until there is an error
const reporter = createClientErrorReporter({
  tabVisitId: tabVisitIdOrNull,
  currentPath: () => window.location.pathname,
  countSiteEvent: (event) => countSiteEvent({ data: event }),
})

const reloadWhenFileIsMissing = createMissingFileReload({
  readReloadTimes: () => window.sessionStorage.getItem(reloadTimesKey),
  saveReloadTimes: (times) => window.sessionStorage.setItem(reloadTimesKey, times),
  now: Date.now,
  currentPage: () => window.location.href,
  schedule: (reload, delayMs) => window.setTimeout(reload, delayMs),
  reload: () => window.location.reload(),
})

// for react's root; the boundary keeps showing what it showed before
export function reportCaughtError(error: unknown): void {
  // what react does itself when it is given no handler
  console.error(error)

  reporter.render(error)
  reloadWhenFileIsMissing(error)
}

// never throws, the page starts after it
export function watchTabErrors(): void {
  try {
    window.addEventListener('error', reporter.unhandled)
    window.addEventListener('unhandledrejection', reporter.rejection)
  } catch {
    // a tab that isn't watched works the same
  }
}
