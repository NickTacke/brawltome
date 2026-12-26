import type { ArtFetch, ArtProgress, Head, PageColors, PlayerInfo, StandInArt } from '@brawltome/match-drawing'
import { askingOnce, brawltomeArtOver, matchColors, standInArt } from '@brawltome/match-drawing'
import type { Ref } from 'react'
import { forwardRef, useCallback, useEffect, useMemo, useState } from 'react'
import { useFocusReturn } from './hooks/use-focus-return'
import type { PreloadState } from './hooks/use-preload'
import { useStalled } from './hooks/use-stalled'
import { lateErrors } from './late-errors'
import type { ReplayViewerHandle, ViewOptions } from './player/MatchPlayer'
import { GAME_ASPECT_RATIO, MatchPlayer } from './player/MatchPlayer'
import { frameMessageOf, isOnItsWay } from './source/frame-message'
import type { Playable } from './source/playable'
import { LOAD_FAILED_NOTE, LOADING_MAP_NOTE, playableOf } from './source/playable'
import type { ReplayAnswer, ReplayArtInput, ReplayMatchInput } from './source/replay-answer'
import { tilePictureOf } from './source/replay-answer'
import { useReplaySource } from './source/use-replay-source'
import { useWait, waitingIdOf } from './source/wait'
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

type Heads = ReadonlyMap<number, Head>

const noHeads: Heads = new Map()

function playersOf(match: ReplayMatchInput, pageColors: PageColors | undefined, heads: Heads): PlayerInfo[] {
  const colors = matchColors(match.players, match.hasTeams, pageColors)

  return match.players.map((player) => ({
    slot: player.slot,
    name: player.name,
    color: colors.get(player.slot),
    side: player.side,
    portraitUrl: player.portraitUrl,
    tilePictureUrl: player.tilePictureUrl,
    head: heads.get(player.slot),
    score: player.score,
  }))
}

// the art adapter for a replay's art, made again only when the art moves or is asked for again; none without art
type ReplayArtOptions = {
  art: ReplayArtInput | null
  // one load of one match's art: the match and how often it was asked for
  load: string
  get: ArtFetch
  // draws the players the art has nothing for
  standIn: StandInArt
  onError: ((error: Error) => void) | undefined
}

// what one load of the art has told so far. a new load starts from nothing, so the next match or the next try never
// shows the last one's percentage or its missing legends
type Told = {
  load: string
  progress: ArtProgress | null
  // the players who keep their portrait because their art failed
  stoodIn: number[]
  // a legend has waited long for art that is still on its way
  isWaiting: boolean
  // the load stopped short of art that isn't any one player's, such as the weapons and effects
  hasStoppedShort: boolean
}

const nothingTold = { progress: null, stoodIn: [], isWaiting: false, hasStoppedShort: false }

function useReplayArt({ art, load, get, standIn, onError }: ReplayArtOptions) {
  const [told, setTold] = useState<Told>({ load, ...nothingTold })
  // kept by the art's address and not by the load, so trying again leaves the heads where they are
  const [found, setFound] = useState<{ manifestUrl: string | undefined; heads: Heads }>()
  const manifestUrl = art?.manifestUrl
  const baseUrl = art?.baseUrl
  // the page may pass a new onError each render, which must not load the art again
  const [errors] = useState(lateErrors)

  useEffect(() => errors.listen(onError), [errors, onError])

  // the load is part of what the adapter is made from, so asking again loads the art afresh
  const adapter = useMemo(() => {
    if (manifestUrl === undefined || baseUrl === undefined) {
      return undefined
    }

    const tell = (change: (before: Told) => Told) => {
      setTold((before) => change(before.load === load ? before : { load, ...nothingTold }))
    }

    // told while a frame is drawn, of the same player at every frame
    const onStoodIn = (slot: number) => {
      tell((before) => (before.stoodIn.includes(slot) ? before : { ...before, stoodIn: [...before.stoodIn, slot] }))
    }

    const onWaitingChange = (isWaiting: boolean) => tell((before) => ({ ...before, isWaiting }))
    const onStoppedShort = () => tell((before) => ({ ...before, hasStoppedShort: true }))
    const onProgress = (progress: ArtProgress) => tell((before) => ({ ...before, progress }))
    const onHeads = (heads: Heads) => setFound({ manifestUrl, heads })
    const options = { manifestUrl, baseUrl, fetch: get, onProgress, onError: errors.report }

    return brawltomeArtOver({ art: standIn, onStoodIn, onWaitingChange, onStoppedShort, onHeads }, options)
  }, [manifestUrl, baseUrl, load, get, standIn, errors])

  const current = told.load === load ? told : { load, ...nothingTold }
  const loaded = current.progress?.startShare ?? 0
  const heads = found && found.manifestUrl === manifestUrl ? found.heads : noHeads

  return { adapter, loaded, told: current, heads }
}

// what stands in for the art, made again only for another match or when one of its pictures moves. the art it is
// first made with names the map for a match whose answer doesn't; art that arrives later finds the level already there
function useStandIn(id: string, match: ReplayMatchInput, art: ReplayArtInput | null, get: ArtFetch): StandInArt {
  const pictures = {
    players: match.players.map((player) => ({ slot: player.slot, pictureUrl: tilePictureOf(player) })),
    map: match.map,
    pictureUrl: match.mapPictureUrl,
    weaponPictures: match.weaponPictureUrls,
  }

  // the match is part of the key: two matches without pictures of their own still play on different maps
  const key = JSON.stringify([id, pictures])
  const [held, setHeld] = useState(() => ({ key, art: standInArt({ ...pictures, art, fetch: get }) }))

  if (held.key === key) {
    return held.art
  }

  const next = { key, art: standInArt({ ...pictures, art, fetch: get }) }

  setHeld(next)

  return next.art
}

// the value the viewer first got for an id: a replay's timeline, so a route that answers with a fresh copy each time
// never starts the match again
function useHeld<Value>(id: string, value: Value): Value {
  const [held, setHeld] = useState({ id, value })

  if (held.id !== id) {
    setHeld({ id, value })

    return value
  }

  return held.value
}

// what the stage says of art that failed after the match began: the players who keep their portrait, or else that
// something other than a player is missing
function lostArtNote(match: ReplayMatchInput, { stoodIn: slots, hasStoppedShort }: Told): string | undefined {
  if (slots.length === 0) {
    return hasStoppedShort ? "Some art didn't load" : undefined
  }

  const only = slots.length === 1 ? match.players.find((player) => player.slot === slots[0]) : undefined

  return only ? `${only.name}'s legend didn't load` : `${slots.length} legends didn't load`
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
  // asked once per attempt, so trying again never reads an answer that arrived broken a second time
  const get = useHeld(`${artAttempt} ${manifestUrl}`, askingOnce(manifestUrl))
  const standIn = useStandIn(playable.id, playable.match, playable.art, get)
  const load = `${artAttempt} ${playable.id}`
  const art = useReplayArt({ art: playable.art, load, get, standIn, onError: props.onError })
  const { adapter, loaded, heads } = art
  const isStalled = useStalled(playable.waitsForArt && adapter !== undefined, `${load} ${manifestUrl} ${loaded}`)
  const timeline = useHeld(playable.id, playable.timeline)
  // the match player keys its players by content, so a new object with the same colours changes nothing
  const players = useMemo(() => playersOf(playable.match, pageColors, heads), [playable.match, pageColors, heads])

  const noteFor = (artState: PreloadState): StageNoteContent | undefined => {
    if (!adapter) {
      return { copy: playable.note, onRetry: playable.canAskAgain ? onAskAgain : undefined }
    }

    if (artState === 'ready') {
      const copy = lostArtNote(playable.match, art.told)

      if (copy) {
        return { copy, onRetry: retryArt }
      }

      // a legend still waiting for their art long after the match began says so, as the first load did
      return art.told.isWaiting ? { copy: playable.note } : undefined
    }

    if (artState === 'failed') {
      return { copy: LOAD_FAILED_NOTE, onRetry: retryArt }
    }

    // the level loads after the legends, and they show together
    return loaded >= 1 ? { copy: LOADING_MAP_NOTE } : { copy: playable.note, loaded }
  }

  // the frame the replay was read in, so nothing moves until the match opens
  const waitingStage = (
    <FrameState
      message={{
        copy: noteFor('loading')?.copy ?? playable.note,
        match: playable.match,
        canRetry: false,
        isPassing: true,
      }}
      playerColors={pageColors}
      isLineHidden={view.controls !== false && adapter !== undefined}
    />
  )

  return (
    <MatchPlayer
      ref={viewerRef}
      {...view}
      timeline={timeline}
      art={adapter}
      standIn={standIn}
      waitsForArt={playable.waitsForArt && !isStalled}
      waitingStage={waitingStage}
      openingShare={adapter ? loaded : undefined}
      isArtComing={playable.isArtComing}
      mapPictureUrl={playable.match.mapPictureUrl}
      players={players}
      noteFor={noteFor}
    />
  )
}

// a replay that failed for good needs no room for a match. its frame is only shorter when that was known from the
// start: one that shrinks later moves the page under the reader
function useIsCompact(hasFailedForGood: boolean): boolean {
  const [hadFailedAtFirst] = useState(hasFailedForGood)

  return hadFailedAtFirst && hasFailedForGood
}

function ReplayViewerWithRef(props: ReplayViewerProps, ref: Ref<ReplayViewerHandle>) {
  const { src, replay, onRetry: retryByPage, playerColors: pageColors, ...view } = props
  const { source, retry } = useReplaySource({ src, replay, onError: props.onError })
  const wait = useWait(waitingIdOf(source))
  const playable = playableOf(source, wait)
  const message = playable ? null : frameMessageOf(source, wait, retryByPage !== undefined)
  const hasFailed = source.status === 'answered' && source.answer.state === 'failed'
  const isCompact = useIsCompact(hasFailed && message?.canRetry === false)
  const returnFocus = useFocusReturn(playable !== null)

  if (playable) {
    return <Player {...view} playable={playable} viewerRef={ref} onAskAgain={retry} playerColors={pageColors} />
  }

  const match = message?.match ?? null
  const hasBar = view.controls !== false

  // a frame that never plays keeps the bar's room only where it stood before, so nothing moves
  const bar =
    hasBar && !isCompact ? (
      <IdleBar
        durationMs={match?.durationMs ?? null}
        isOnItsWay={isOnItsWay(source)}
        track={view.track ?? true}
        replayFile={view.replayFile}
      />
    ) : null

  const stage = message ? (
    <FrameState
      message={message}
      playerColors={pageColors}
      onRetry={(hasFailed && retryByPage) || retry}
      hasStart={hasBar && isOnItsWay(source)}
      onFocusLost={returnFocus}
    />
  ) : null

  return (
    <ViewerShell
      className={view.className}
      style={view.style}
      aspectRatio={view.aspectRatio ?? GAME_ASPECT_RATIO}
      isCompact={isCompact}
      stage={stage}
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
