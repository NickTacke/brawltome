import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react'
import type { ListFilter, MatchesPage } from './matches-model'
import { useKeptState } from './memory/use-kept-state'

type LoadPage = (options: { data: ListFilter }) => Promise<MatchesPage>

type Checked = { page: MatchesPage; filter: ListFilter }

function isSame(one: ListFilter, other: ListFilter): boolean {
  return one.queue === other.queue && one.q === other.q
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

// the page as the route loaded it, or as a refresh found it since. a refresh that gets no answer leaves it as it is,
// where reloading the route would put an error in its place. it always asks for the queue and search on screen, also
// for an upload that began under another one
export function useFreshPage(
  routePage: MatchesPage,
  { queue, q }: ListFilter,
  loadPage: LoadPage,
): { page: MatchesPage; refresh: () => Promise<void> } {
  const [checked, setChecked] = useKeptState<Checked | null>('checked', () => null)

  const shownFilter = useRef<ListFilter>({ queue, q })

  useLayoutEffect(() => {
    shownFilter.current = { queue, q }
  }, [queue, q])

  const refresh = useCallback(async () => {
    let asked = shownFilter.current
    let page = await loadPage({ data: asked }).catch(() => null)

    // another queue was picked meanwhile, or another text searched for
    while (!isSame(asked, shownFilter.current)) {
      asked = shownFilter.current
      page = await loadPage({ data: asked }).catch(() => null)
    }

    if (page) {
      const answer: Checked = { page, filter: asked }

      setChecked((last) => newerOf(answer, last))
    }
  }, [loadPage, setChecked])

  // the route read this page before the last refresh of the other one, and may miss what that one found
  const catchUp = useEffectEvent((shown: ListFilter) => {
    if (checked && !isSame(checked.filter, shown) && loadedAtOf(checked.page) > loadedAtOf(routePage)) {
      void refresh()
    }
  })

  useEffect(() => catchUp({ queue, q }), [queue, q])

  return { page: newerOf({ page: routePage, filter: { queue, q } }, checked).page, refresh }
}
