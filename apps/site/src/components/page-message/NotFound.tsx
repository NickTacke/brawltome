import { SearchBox } from '../search/SearchBox'
import { UnknownLegend } from './message-art'
import { PageMessage } from './PageMessage'

// with the search under it, the way to the player or guild the visitor meant
export function NotFoundMessage({ title, detail }: { title: string; detail: string }) {
  return (
    <PageMessage art={<UnknownLegend />} title={title} detail={detail}>
      <SearchBox />
    </PageMessage>
  )
}

export function NotFound() {
  return <NotFoundMessage title="Page not found" detail="There's nothing at this address." />
}
