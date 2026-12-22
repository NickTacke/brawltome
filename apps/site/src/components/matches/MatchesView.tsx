import { getMatchesPage } from '../../server/replays'
import { ComingSoonPage } from '../coming-soon/ComingSoonPage'
import { HeadAction, UploadAction } from './head/HeadActions'
import { MatchesHead } from './head/MatchesHead'
import { PagedMatches } from './list/PagedMatches'
import type { MatchesPage, Queue, ViewName } from './matches-model'
import { hiddenInList, readyMatchesOf, uploadsInView, viewsOf } from './matches-model'
import { OlderMatches } from './older/OlderMatches'
import { DropHere } from './upload/DropHere'
import { DropZone } from './upload/DropZone'
import { PendingUploads } from './upload/PendingUploads'
import { useChecksWhileReading } from './upload/use-checks-while-reading'
import { useReplayUpload } from './upload/use-replay-upload'
import { useFreshPage } from './use-fresh-page'

// as wide as the stats page and the leaderboards, centred by margin: a translate would hold fixed children in the page
const widePage =
  'relative xl:[--page:min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:ml-[calc((100%-var(--page))/2)] xl:w-[var(--page)]'

type SignedInPage = Extract<MatchesPage, { kind: 'signedIn' }>
type VisitorPage = Exclude<MatchesPage, { kind: 'comingSoon' }>

type MatchesViewProps<Page> = { page: Page; list?: ViewName | undefined; queue?: Queue | undefined }

export function MatchesView({ page: routePage, list, queue }: MatchesViewProps<MatchesPage>) {
  const { page, refresh } = useFreshPage(routePage, queue, getMatchesPage)

  if (page.kind === 'comingSoon') {
    return <ComingSoonPage slug="matches" />
  }

  return (
    <div className={widePage}>
      {page.kind === 'signedIn' && page.canUpload ? (
        <UploaderMatches page={page} list={list} queue={queue} refresh={refresh} />
      ) : (
        <VisitorMatches page={page} queue={queue} />
      )}
    </div>
  )
}

// a visitor who can't upload sees everyone's matches, with the one step that would let them
function VisitorMatches({ page, queue }: MatchesViewProps<VisitorPage>) {
  return (
    <>
      <MatchesHead action={<HeadAction page={page} />} views={['everyone']} current="everyone" queue={queue} />
      <PagedMatches name="everyone" first={page.recent} queue={queue} yourId={null} loadedAt={page.loadedAt} />
    </>
  )
}

const noMatches = { matches: [], nextCursor: null }

type UploaderMatchesProps = MatchesViewProps<SignedInPage> & { refresh: () => Promise<void> }

function UploaderMatches({ page, list, queue, refresh }: UploaderMatchesProps) {
  const upload = useReplayUpload(refresh)
  const loadedAt = new Date(page.loadedAt)
  const uploads = uploadsInView(page.replays, loadedAt)
  const views = viewsOf(page)
  const current = views.find((view) => view === list) ?? views[0] ?? 'everyone'
  const lists = { yours: page.mine, everyone: page.recent, older: page.older ?? noMatches }
  const ready = hiddenInList([...upload.known, ...readyMatchesOf(page.replays, loadedAt)], lists[current].matches)

  useChecksWhileReading(page.replays, refresh)

  return (
    <DropZone upload={upload}>
      <MatchesHead action={<UploadAction upload={upload} />} views={views} current={current} queue={queue} />
      <PendingUploads uploads={uploads} ready={ready} message={upload.message} refusals={upload.refusals} />
      {views.includes('yours') ? null : <DropHere upload={upload} />}
      {current === 'older' ? (
        <OlderMatches first={lists.older} queue={queue} />
      ) : (
        <PagedMatches
          name={current}
          first={lists[current]}
          queue={queue}
          yourId={current === 'yours' ? (page.mine.player?.brawlhallaId ?? null) : null}
          loadedAt={page.loadedAt}
        />
      )}
    </DropZone>
  )
}
