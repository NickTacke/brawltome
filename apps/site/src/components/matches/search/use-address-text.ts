import { useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { addressText } from './search-text'

declare module '@tanstack/react-router' {
  interface HistoryState {
    // the address was reached by typing, so more typing may replace it
    isTyped?: boolean
  }
}

// the search text in the address, which has it as soon as it is asked for, while the page still shows the one before
export function useAddressText(shown: string | undefined): {
  text: string | undefined
  search: (text: string | undefined) => void
} {
  const location = useRouterState({ select: (state) => state.location })
  const { history } = useRouter()
  const navigate = useNavigate()

  // on the way to another page the address says nothing about this one
  const text = location.pathname === '/matches' ? textIn(location.search) : shown

  // the letters of one search are one step in the history. starting one, ending one, and typing after a tab was picked
  // are steps of their own, so back never skips a tab
  function search(next: string | undefined) {
    const isTyped = next !== undefined

    void navigate({
      to: '/matches',
      search: (previous) => ({ ...previous, q: next }),
      state: { isTyped },
      replace: isTyped && history.location.state.isTyped === true,
      resetScroll: false,
    })
  }

  return { text, search }
}

function textIn({ q }: { q?: unknown }): string | undefined {
  return typeof q === 'string' || typeof q === 'number' ? addressText(String(q)) : undefined
}
