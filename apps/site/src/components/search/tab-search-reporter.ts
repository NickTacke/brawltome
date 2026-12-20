import { countSiteEvent } from '../../server/visits'
import { tabVisitIdOrNull } from '../visits/tab-visit-id'
import type { SearchReporter } from './search-reporter'
import { createSearchReporter } from './search-reporter'

// browser only
export function tabSearchReporter(): SearchReporter | null {
  const visitId = tabVisitIdOrNull()

  if (visitId === null) {
    return null
  }

  return createSearchReporter({
    visitId,
    currentPath: () => window.location.pathname,
    countSiteEvent: (event) => countSiteEvent({ data: event }),
  })
}
