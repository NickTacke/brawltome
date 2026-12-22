import { useRouterState } from '@tanstack/react-router'

type PickedSearchInput<Search> = {
  // the address of the board
  path: string
  // the search of the board on screen
  shown: Search
  parse: (search: Record<string, unknown>) => Search
}

// the location changes as soon as a filter is picked, the route's own search only once the board has loaded. a link to
// another page changes the location too, but its search says nothing about this board
export function usePickedSearch<Search>({ path, shown, parse }: PickedSearchInput<Search>): Search {
  const location = useRouterState({ select: (state) => state.location })

  return location.pathname === path ? parse(location.search) : shown
}
