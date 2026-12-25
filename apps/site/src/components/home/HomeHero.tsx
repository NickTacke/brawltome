import { MovingLogo } from '../logo/MovingLogo'
import { SearchBox } from '../search/SearchBox'

export function HomeHero() {
  return (
    <div className="flex flex-col items-center gap-y-5">
      <h1 className="sr-only">BrawlTome</h1>
      <div data-search-dim>
        <MovingLogo className="size-44 sm:size-56" />
      </div>
      <SearchBox />
    </div>
  )
}
