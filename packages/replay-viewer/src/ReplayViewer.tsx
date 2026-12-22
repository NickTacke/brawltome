import type { Ref } from 'react'
import { forwardRef, useCallback, useEffect, useMemo, useState } from 'react'
import type { ArtAdapter } from './art-adapter'
import type { ArtFetch, ArtProgress } from './brawltome-art/art-options'
import { askingOnce } from './brawltome-art/ask-once'
import { brawltomeArt } from './brawltome-art/brawltome-art'
import type { PreloadState } from './hooks/use-preload'
import { lateErrors } from './late-errors'
import type { PlayerInfo } from './match'
import type { ReplayViewerHandle, ViewOptions } from './player/MatchPlayer'
import { GAME_ASPECT_RATIO, MatchPlayer } from './player/MatchPlayer'
import type { PageColors } from './slot-colors'
import { matchColors } from './slot-colors'
import { frameMessageOf, isOnItsWay } from './source/frame-message'
import type { Playable } from './source/playable'
import { LOAD_FAILED_NOTE, playableOf } from './source/playable'
import type { ReplayAnswer, ReplayArtInput, ReplayMatchInput } from './source/replay-answer'
import { useReplaySource } from './source/use-replay-source'
import { useWait, waitingIdOf } from './source/wait'
import { standInArt } from './stand-in-art/stand-in-art'
import { FrameState } from './ui/FrameState'
import { IdleBar } from './ui/IdleBar'
import type { StageNoteContent } from './ui/StageNote'
import { ViewerShell } from './ui/ViewerShell'

export type ReplayViewerProps = ViewOptions & {
  // your route that answers with @brawltome/api-client's getReplay(id). the viewer asks it again while the replay is
  // parsed or drawn
  src?: string
  // that same answer, for a page that has it already. with src too, the viewer asks src again until it is ready
  replay?: ReplayAnswer
  // for a page that passes replay and can get it again: a failed answer that plays nothing then offers Try again,
  // which calls this
  onRetry?: () => void
  // a colour per slot, over the viewer's own, so the match reads in the page's colours. slots left out keep the
  // viewer's
  playerColors?: PageColors
}

// art that arrives within this never follows a flash of the players' portraits
const standInAfterMs = 1200

function playersOf(match: ReplayMatchInput, pageColors: PageColors | undefined): PlayerInfo[] {
  const colors = matchColors(match.players, match.hasTeams, pageColors)

  return match.players.map((player) => ({
    slot: player.slot,
    name: player.name,
    color: colors.get(player.slot),
    side: player.side,
  }))
}

// the art adapter for a replay's art, made again only when the art moves or is asked for again; none without art
type ReplayArtOptions = {
  art: ReplayArtInput | null
  attempt: number
  get: ArtFetch
  onError: ((error: Error) => void) | undefined
}

function useReplayArt({ art, attempt, get, onError }: ReplayArtOptions) {
  const [progress, setProgress] = useState<ArtProgress | null>(null)
  const manifestUrl = art?.manifestUrl
  const baseUrl = art?.baseUrl
  // the page may pass a new onError each render, which must not load the art again
  const [errors] = useState(lateErrors)

  useEffect(() => errors.listen(onError), [errors, onError])

  // an attempt is part of what the adapter is made from, so asking again loads the art afresh
  const made = useMemo(() => {
    if (manifestUrl === undefined || baseUrl === undefined) {
      return { attempt, adapter: undefined }
    }

    const options = { manifestUrl, baseUrl, fetch: get, onProgress: setProgress, onError: errors.report }

    return { attempt, adapter: brawltomeArt(options) }
  }, [manifestUrl, baseUrl, attempt, get, errors])

  const loaded = progress && progress.total > 0 ? progress.loaded / progress.total : 0

  return { adapter: made.adapter, loaded }
}

// what stands in for the art, made again only when one of its pictures moves
function useStandIn(match: ReplayMatchInput, art: ReplayArtInput | null, get: ArtFetch): ArtAdapter {
  const options = {
    art,
    fetch: get,
    players: match.players.map((player) => ({ slot: player.slot, portraitUrl: player.portraitUrl })),
    map: match.map,
    pictureUrl: match.mapPictureUrl,
  }

  const key = JSON.stringify(options)
  const [held, setHeld] = useState(() => ({ key, art: standInArt(options) }))

  if (held.key === key) {
    return held.art
  }

  const next = { key, art: standInArt(options) }

  setHeld(next)

  return next.art
}

// the timeline the viewer first got for a replay, so a route that answers with a fresh copy each time never starts
// the match again
function useHeld<Value>(id: string, value: Value): Value {
  const [held, setHeld] = useState({ id, value })

  if (held.id !== id) {
    setHeld({ id, value })

    return value
  }

  return held.value
}

type PlayerProps = ViewOptions & {
  playable: Playable
  viewerRef: Ref<ReplayViewerHandle>
  onAskAgain: () => void
  playerColors: PageColors | undefined
}

function Player(props: PlayerProps) {
  const { playable, viewerRef, onAskAgain, playerColors: pageColors, ...view } = props
  const [artAttempt, setArtAttempt] = useState(0)
  const retryArt = useCallback(() => setArtAttempt((count) => count + 1), [])
  const manifestUrl = playable.art?.manifestUrl
  const get = useMemo(() => askingOnce(manifestUrl), [manifestUrl])
  const { adapter, loaded } = useReplayArt({ art: playable.art, attempt: artAttempt, get, onError: props.onError })
  const standIn = useStandIn(playable.match, playable.art, get)
  const timeline = useHeld(playable.id, playable.timeline)
  // the match player keys its players by content, so a new object with the same colours changes nothing
  const players = useMemo(() => playersOf(playable.match, pageColors), [playable.match, pageColors])

  const noteFor = (artState: PreloadState): StageNoteContent => {
    if (!adapter) {
      return { copy: playable.note, onRetry: playable.canAskAgain ? onAskAgain : undefined }
    }

    return artState === 'failed' ? { copy: LOAD_FAILED_NOTE, onRetry: retryArt } : { copy: playable.note, loaded }
  }

  return (
    <MatchPlayer
      ref={viewerRef}
      {...view}
      timeline={timeline}
      art={adapter}
      standIn={standIn}
      standInAfterMs={adapter ? standInAfterMs : 0}
      isArtComing={playable.isArtComing}
      players={players}
      noteFor={noteFor}
    />
  )
}

function ReplayViewerWithRef(props: ReplayViewerProps, ref: Ref<ReplayViewerHandle>) {
  const { src, replay, onRetry: retryByPage, playerColors: pageColors, ...view } = props
  const { source, retry } = useReplaySource({ src, replay, onError: props.onError })
  const wait = useWait(waitingIdOf(source))
  const playable = playableOf(source, wait)

  if (playable) {
    return <Player {...view} playable={playable} viewerRef={ref} onAskAgain={retry} playerColors={pageColors} />
  }

  const message = frameMessageOf(source, wait, retryByPage !== undefined)
  const match = message?.match ?? null
  const hasFailed = source.status === 'answered' && source.answer.state === 'failed'

  const bar =
    view.controls === false ? null : (
      <IdleBar durationMs={match?.durationMs ?? null} isOnItsWay={isOnItsWay(source)} hasTrack={view.track ?? true} />
    )

  return (
    <ViewerShell
      className={view.className}
      style={view.style}
      aspectRatio={view.aspectRatio ?? GAME_ASPECT_RATIO}
      stage={
        message ? (
          <FrameState message={message} playerColors={pageColors} onRetry={(hasFailed && retryByPage) || retry} />
        ) : null
      }
      bar={bar}
    >
      {view.children}
    </ViewerShell>
  )
}

// ReplayViewer plays a match back from the BrawlTome replay API, in the game's own art. give it src, your route that
// answers with getReplay, or the answer itself as replay
export const ReplayViewer = forwardRef(ReplayViewerWithRef)

ReplayViewer.displayName = 'ReplayViewer'
