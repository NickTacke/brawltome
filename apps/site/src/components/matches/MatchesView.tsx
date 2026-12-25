import { getMatchesPage } from '../../server/replays'
import { ComingSoonPage } from '../coming-soon/ComingSoonPage'
import { HeadAction, UploadAction } from './head/HeadActions'
import { MatchesHead } from './head/MatchesHead'
import { FailedList } from './list/FailedList'
import { PagedMatches } from './list/PagedMatches'
import type { ListFilter, LoadedPage, MatchesPage, ViewName } from './matches-model'
import { hiddenInList, readyMatchesOf, uploadsInView, viewsOf } from './matches-model'
import { OlderMatches } from './older/OlderMatches'
import { SearchStatus } from './search/SearchStatus'
import { DropHere } from './upload/DropHere'
import { DropZone } from './upload/DropZone'
import { PendingUploads } from './upload/PendingUploads'
import { useChecksWhileReading } from './upload/use-checks-while-reading'
import { useReplayUpload } from './upload/use-replay-upload'
import { useFreshPage } from './use-fresh-page'
import { useForgetFailure, useLoadAgain } from './use-load-again'

// as wide as the stats page and the leaderboards, centred by margin: a translate would hold fixed children in the page
const widePage =
  'relative xl:[--page:min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:ml-[calc((100%-var(--page))/2)] xl:w-[var(--page)]'

type SignedInPage = Extract<MatchesPage, { kind: 'signedIn' }>
type VisitorPage = Exclude<MatchesPage, { kind: 'comingSoon' }>

type MatchesViewProps = { page: LoadedPage; filter?: ListFilter; list?: ViewName | undefined }

type FilteredProps<Page> = {
  page: Page
  filter: ListFilter
  // the page is of another queue or search, and the lists of this one didn't come
  hasFailed: boolean
  loadAgain: () => Promise<void>
}

export function MatchesView({ page: loaded, list, filter = {} }: MatchesViewProps) {
  const { page, hasFailed, refresh } = useFreshPage(loaded, filter, getMatchesPage)
  const loadAgain = useLoadAgain()

  useForgetFailure(loaded)

  if (page.kind === 'comingSoon') {
    return <ComingSoonPage slug="matches" />
  }

  return (
    <div className={widePage}>
      {page.kind === 'signedIn' && page.canUpload ? (
        <UploaderMatches
          page={page}
          list={list}
          filter={filter}
          hasFailed={hasFailed}
          loadAgain={loadAgain}
          refresh={refresh}
        />
      ) : (
        <VisitorMatches page={page} filter={filter} hasFailed={hasFailed} loadAgain={loadAgain} />
      )}
    </div>
  )
}

// a visitor who can't upload sees everyone's matches, with the one step that would let them
function VisitorMatches({ page, filter, hasFailed, loadAgain }: FilteredProps<VisitorPage>) {
  return (
    <>
      <MatchesHead action={<HeadAction page={page} />} views={['everyone']} current="everyone" filter={filter} />
      <SearchStatus q={filter.q} list={page.recent} hasFailed={hasFailed} />
      {hasFailed ? (
        <FailedList onRetry={loadAgain} />
      ) : (
        <PagedMatches name="everyone" first={page.recent} filter={filter} yourId={null} loadedAt={page.loadedAt} />
      )}
    </>
  )
}

const noMatches = { matches: [], nextCursor: null }

type UploaderMatchesProps = FilteredProps<SignedInPage> & { list: ViewName | undefined; refresh: () => Promise<void> }

type PickedListProps = Pick<UploaderMatchesProps, 'page' | 'filter'> & { current: ViewName }

function PickedList({ page, filter, current }: PickedListProps) {
  if (current === 'older') {
    return <OlderMatches first={page.older ?? noMatches} filter={filter} />
  }

  const isYours = current === 'yours'

  return (
    <PagedMatches
      name={current}
      first={isYours ? page.mine : page.recent}
      filter={filter}
      yourId={isYours ? (page.mine.player?.brawlhallaId ?? null) : null}
      loadedAt={page.loadedAt}
      hasEveryones={isYours && page.recent.matches.length > 0}
    />
  )
}

function UploaderMatches({ page, list, filter, hasFailed, loadAgain, refresh }: UploaderMatchesProps) {
  const upload = useReplayUpload(refresh)
  const loadedAt = new Date(page.loadedAt)
  const uploads = uploadsInView(page.replays, loadedAt)
  const views = viewsOf(page)
  const current = views.find((view) => view === list) ?? views[0] ?? 'everyone'
  const lists = { yours: page.mine, everyone: page.recent, older: page.older ?? noMatches }
  const ready = [...upload.known, ...readyMatchesOf(page.replays, loadedAt)]
  // a search shows what it found and nothing else
  const linked = filter.q ? [] : hiddenInList(ready, lists[current].matches)

  useChecksWhileReading(page.replays, refresh)

  return (
    <DropZone upload={upload}>
      <MatchesHead action={<UploadAction upload={upload} />} views={views} current={current} filter={filter} />
      <PendingUploads uploads={uploads} ready={linked} message={upload.message} refusals={upload.refusals} />
      <SearchStatus q={filter.q} list={lists[current]} hasFailed={hasFailed} />
      {views.includes('yours') ? null : <DropHere upload={upload} />}
      {hasFailed ? <FailedList onRetry={loadAgain} /> : <PickedList page={page} filter={filter} current={current} />}
    </DropZone>
  )
}
