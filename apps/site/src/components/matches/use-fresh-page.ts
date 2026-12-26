import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react'
import type { ListFilter, LoadedPage, MatchesPage } from './matches-model'
import { useKeptState } from './memory/use-kept-state'

type LoadPage = (options: { data: ListFilter }) => Promise<MatchesPage>

type Checked = { page: MatchesPage; filter: ListFilter }

function isSame(one: ListFilter, other: ListFilter): boolean {
  return one.queue === other.queue && one.q === other.q && one.unranked === other.unranked
}

function loadedAtOf(page: MatchesPage): string {
  return page.kind === 'comingSoon' ? '' : page.loadedAt
}

// the later of the two, so a slow answer never undoes a quicker one. a page of another queue or search doesn't count
function newerOf(current: Checked, last: Checked | null): Checked {
  if (!last || !isSame(last.filter, current.filter)) {
    return current
  }

  return loadedAtOf(last.page) > loadedAtOf(current.page) ? last : current
}

// the page of the queue and search asked for, or null when it can't be had
function answerFor(loaded: LoadedPage, filter: ListFilter, checked: Checked | null): Checked | null {
  if (loaded.kind !== 'failed') {
    return newerOf({ page: loaded, filter }, checked)
  }

  return checked && isSame(checked.filter, filter) ? checked : null
}

type FreshPage = {
  page: MatchesPage
  // the page is the last one there was, for another queue or search
  hasFailed: boolean
  refresh: () => Promise<void>
}

// the page as the route loaded it, or as a refresh found it since. a refresh that gets no answer leaves it as it is,
// where reloading the route would put an error in its place. it always asks for the queue and search on screen, also
// for an upload that began under another one. when the route found nothing, the last page stays
export function useFreshPage(loaded: LoadedPage, { queue, q, unranked }: ListFilter, loadPage: LoadPage): FreshPage {
  const [checked, setChecked] = useKeptState<Checked | null>('checked', () => null)
  const [lastShown, setLastShown] = useKeptState<Checked | null>('shown', () => null)
  const answer = answerFor(loaded, { queue, q, unranked }, checked)
  const shown = answer ?? lastShown

  if (answer && answer.page !== lastShown?.page) {
    setLastShown(answer)
  }

  const shownFilter = useRef<ListFilter>({ queue, q, unranked })

  useLayoutEffect(() => {
    shownFilter.current = { queue, q, unranked }
  }, [queue, q, unranked])

  const refresh = useCallback(async () => {
    let asked = shownFilter.current
    let page = await loadPage({ data: asked }).catch(() => null)

    // another queue was picked meanwhile, or another text searched for
    while (!isSame(asked, shownFilter.current)) {
      asked = shownFilter.current
      page = await loadPage({ data: asked }).catch(() => null)
    }

    if (page) {
      const found: Checked = { page, filter: asked }

      setChecked((last) => newerOf(found, last))
    }
  }, [loadPage, setChecked])

  // the route read this page before the last refresh of the other one, and may miss what that one found
  const catchUp = useEffectEvent((asked: ListFilter) => {
    const isBehind = checked && loaded.kind !== 'failed' && loadedAtOf(checked.page) > loadedAtOf(loaded)

    if (isBehind && !isSame(checked.filter, asked)) {
      void refresh()
    }
  })

  useEffect(() => catchUp({ queue, q, unranked }), [queue, q, unranked])

  // nothing was ever there to keep, so it is the whole page that failed
  if (!shown) {
    throw loaded.kind === 'failed' ? loaded.error : new Error('show matches: no page was loaded')
  }

  return { page: shown.page, hasFailed: !isSame(shown.filter, { queue, q, unranked }), refresh }
}
