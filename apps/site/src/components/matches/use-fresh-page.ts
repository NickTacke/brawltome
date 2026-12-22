import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { MatchesPage, Queue } from './matches-model'

type LoadPage = (options: { data: { queue: Queue | undefined } }) => Promise<MatchesPage>

type Checked = { page: MatchesPage; queue: Queue | undefined }

function loadedAtOf(page: MatchesPage): string {
  return page.kind === 'comingSoon' ? '' : page.loadedAt
}

// the later of the two, so a slow answer never undoes a quicker one. a page of another queue doesn't count
function newerOf(current: Checked, last: Checked | null): Checked {
  if (!last || last.queue !== current.queue) {
    return current
  }

  return loadedAtOf(last.page) > loadedAtOf(current.page) ? last : current
}

// the page as the route loaded it, or as a refresh found it since. a refresh that gets no answer leaves it as it is,
// where reloading the route would put an error in its place. it always asks for the queue on screen, also for an upload
// that began under another one
export function useFreshPage(
  routePage: MatchesPage,
  queue: Queue | undefined,
  loadPage: LoadPage,
): { page: MatchesPage; refresh: () => Promise<void> } {
  const [checked, setChecked] = useState<Checked | null>(null)

  const shownQueue = useRef(queue)

  useLayoutEffect(() => {
    shownQueue.current = queue
  }, [queue])

  const refresh = useCallback(async () => {
    let asked = shownQueue.current
    let page = await loadPage({ data: { queue: asked } }).catch(() => null)

    // another queue was picked meanwhile
    while (asked !== shownQueue.current) {
      asked = shownQueue.current
      page = await loadPage({ data: { queue: asked } }).catch(() => null)
    }

    if (page) {
      const answer: Checked = { page, queue: asked }

      setChecked((last) => newerOf(answer, last))
    }
  }, [loadPage])

  // the route read this queue's page before the last refresh of the other one, and may miss what that one found
  const catchUp = useEffectEvent((shown: Queue | undefined) => {
    if (checked && checked.queue !== shown && loadedAtOf(checked.page) > loadedAtOf(routePage)) {
      void refresh()
    }
  })

  useEffect(() => catchUp(queue), [queue])

  return { page: newerOf({ page: routePage, queue }, checked).page, refresh }
}
