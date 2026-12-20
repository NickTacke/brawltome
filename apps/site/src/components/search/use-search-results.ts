import { useEffect, useState } from 'react'
import { searchPlayersAndGuilds } from '../../server/search'
import { searchTerm } from './search-keys'
import type { SearchAnswer, SearchRun } from './search-run'
import { emptyResults, runSearch } from './search-run'
import { tabSearchReporter } from './tab-search-reporter'

export type { SearchAnswer, SearchStatus } from './search-run'

const debounceMs = 250
const idleAnswer: SearchAnswer = { status: 'idle', results: emptyResults }

// the answer with the text it is for
type Shown = { query: string; answer: SearchAnswer }

// cleared text clears the answer; other text keeps the last results up while the next ones load, so the rows don't
// flicker on every key
function answerWhileSearching(query: string, current: SearchAnswer): SearchAnswer {
  if (searchTerm(query) === null) {
    return idleAnswer
  }

  return { status: 'searching', results: current.results }
}

/** Searches a moment after typing stops, and only keeps the answer for the latest text. */
export function useSearchResults(query: string): SearchAnswer {
  const [shown, setShown] = useState<Shown>(() => ({ query, answer: answerWhileSearching(query, idleAnswer) }))

  if (shown.query !== query) {
    setShown({ query, answer: answerWhileSearching(query, shown.answer) })
  }

  useEffect(() => {
    const term = searchTerm(query)

    if (term === null) {
      return
    }

    let isStale = false

    const run: SearchRun = {
      term,
      search: (text) => searchPlayersAndGuilds({ data: text }),
      nowMs: () => performance.now(),
      isStale: () => isStale,
      show: (answer) => setShown({ query, answer }),
      reporter: tabSearchReporter(),
    }

    const timer = setTimeout(() => void runSearch(run), debounceMs)

    return () => {
      isStale = true
      clearTimeout(timer)
    }
  }, [query])

  return shown.answer
}
