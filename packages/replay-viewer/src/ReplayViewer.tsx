import type { Ref } from 'react'
import { forwardRef, useCallback, useEffect, useMemo, useState } from 'react'
import type { ArtProgress } from './brawltome-art/art-options'
import { brawltomeArt } from './brawltome-art/brawltome-art'
import { lateErrors } from './late-errors'
import type { PlayerInfo } from './match'
import type { ReplayViewerHandle, ViewOptions } from './player/MatchPlayer'
import { GAME_ASPECT_RATIO, MatchPlayer } from './player/MatchPlayer'
import type { PageColors } from './slot-colors'
import { matchColors } from './slot-colors'
import { frameMessageOf, isOnItsWay } from './source/frame-message'
import type { ReplayAnswer, ReplayArtInput, ReplayMatchInput } from './source/replay-answer'
import { useReplaySource } from './source/use-replay-source'
import { FrameState } from './ui/FrameState'
import { IdleBar } from './ui/IdleBar'
import { ViewerShell } from './ui/ViewerShell'

export type ReplayViewerProps = ViewOptions & {
  // your route that answers with @brawltome/api-client's getReplay(id). the viewer asks it again while the replay is
  // parsed or drawn
  src?: string
  // that same answer, for a page that has it already. with src too, the viewer asks src again until it is ready
  replay?: ReplayAnswer
  // a colour per slot, over the viewer's own, so the match reads in the page's colours. slots left out keep the
  // viewer's
  playerColors?: PageColors
}

type ReadyAnswer = Extract<ReplayAnswer, { state: 'ready' }>

function playersOf(match: ReplayMatchInput, pageColors: PageColors | undefined): PlayerInfo[] {
  const colors = matchColors(match.players, match.hasTeams, pageColors)

  return match.players.map((player) => ({
    slot: player.slot,
    name: player.name,
    color: colors.get(player.slot),
    side: player.side,
  }))
}

// the art adapter for a replay's art, made again only when the art moves
function useReplayArt(art: ReplayArtInput, onError: ((error: Error) => void) | undefined) {
  const [progress, setProgress] = useState<ArtProgress | null>(null)
  const { manifestUrl, baseUrl } = art
  // the page may pass a new onError each render, which must not load the art again
  const [errors] = useState(lateErrors)

  useEffect(() => errors.listen(onError), [errors, onError])

  const adapter = useMemo(
    () => brawltomeArt({ manifestUrl, baseUrl, onProgress: setProgress, onError: errors.report }),
    [manifestUrl, baseUrl, errors],
  )

  const loaded = progress && progress.total > 0 ? progress.loaded / progress.total : 0

  return { adapter, loaded }
}

type ReadyPlayerProps = ViewOptions & {
  answer: ReadyAnswer
  viewerRef: Ref<ReplayViewerHandle>
  onRetry: () => void
  playerColors: PageColors | undefined
}

function ReadyPlayer(props: ReadyPlayerProps) {
  const { answer, viewerRef, playerColors: pageColors, ...view } = props
  const { adapter, loaded } = useReplayArt(answer.art, props.onError)
  // the match player keys its players by content, so a new object with the same colours changes nothing
  const players = useMemo(() => playersOf(answer.match, pageColors), [answer.match, pageColors])

  return (
    <MatchPlayer
      ref={viewerRef}
      {...view}
      timeline={answer.timeline}
      art={adapter}
      players={players}
      artLoaded={loaded}
    />
  )
}

function ReplayViewerWithRef(props: ReplayViewerProps, ref: Ref<ReplayViewerHandle>) {
  const { src, replay, playerColors: pageColors, ...view } = props
  const { source, retry } = useReplaySource({ src, replay, onError: props.onError })
  // a new attempt mounts the player afresh, which loads its art again
  const [artAttempt, setArtAttempt] = useState(0)
  const retryArt = useCallback(() => setArtAttempt((count) => count + 1), [])
  const message = frameMessageOf(source)

  if (!message && source.status === 'answered' && source.answer.state === 'ready') {
    return (
      <ReadyPlayer
        key={artAttempt}
        {...view}
        answer={source.answer}
        viewerRef={ref}
        onRetry={retryArt}
        playerColors={pageColors}
      />
    )
  }

  const match = message?.match ?? null

  const bar =
    view.controls === false ? null : (
      <IdleBar durationMs={match?.durationMs ?? null} isOnItsWay={isOnItsWay(source)} hasTrack={view.track ?? true} />
    )

  return (
    <ViewerShell
      className={view.className}
      style={view.style}
      aspectRatio={view.aspectRatio ?? GAME_ASPECT_RATIO}
      stage={message ? <FrameState message={message} playerColors={pageColors} onRetry={retry} /> : null}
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
