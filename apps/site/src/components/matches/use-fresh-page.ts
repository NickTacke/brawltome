import { useCallback, useState } from 'react'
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
// where reloading the route would put an error in its place
export function useFreshPage(
  routePage: MatchesPage,
  queue: Queue | undefined,
  loadPage: LoadPage,
): { page: MatchesPage; refresh: () => Promise<void> } {
  const [checked, setChecked] = useState<Checked | null>(null)

  const refresh = useCallback(async () => {
    const page = await loadPage({ data: { queue } }).catch(() => null)

    if (page) {
      setChecked((last) => newerOf({ page, queue }, last))
    }
  }, [queue, loadPage])

  return { page: newerOf({ page: routePage, queue }, checked).page, refresh }
}
