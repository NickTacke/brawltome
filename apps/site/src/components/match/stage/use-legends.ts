import type { MatchDetailContract } from '@brawltome/contracts'
import type { CameraTrack, Replay, Timeline } from '@brawltome/replay-player'
import { cameraOptions, cameraTrack } from '@brawltome/replay-player'
import { useEffect, useMemo, useState } from 'react'
import { fetchPlaybackTimeline } from './playback-timeline'
import { useStageTools } from './stage-tools'

// what drawing the match's legends needs: the art the replay worker exported for it, and the playback timeline the
// legends, the tokens and the game's camera are drawn from. the timeline loads whatever the art's state, as the
// tokens that stand in for the legends play from it too

type Art = MatchDetailContract['art']

// drawing: the replay worker hasn't exported the match's art yet
export type LegendsState = 'drawing' | 'loading' | 'ready' | 'unavailable'

export type Legends = {
  replay: Replay | null
  timeline: Timeline | null
  track: CameraTrack | null
  state: LegendsState
  // true while the art downloads; a match whose art is still being exported waits without it
  isDownloading: boolean
}

type Load<Value> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'loaded'; value: Value }
  | { status: 'failed' }

// the page draws a frame per display refresh, which is 60 a second on most screens; the game's camera updates once per
// drawn frame, so it is played at that rate
const framesPerSecond = 60

// a queued or failed export keeps the last good manifest, so art shows whenever there is one; without one, only a
// match whose art is queued is still waiting for its legends. without a timeline nothing could play the art, so none
// is downloaded
function manifestOf(art: Art, playbackPath: string | null): { manifestUrl: string; baseUrl: string } | null {
  if (!playbackPath || !art.manifestUrl || !art.baseUrl) {
    return null
  }

  return { manifestUrl: art.manifestUrl, baseUrl: art.baseUrl }
}

/** Whether the legends are on the way, drawn, or not coming, from how far the art and the timeline have loaded. */
export function legendsStateOf(art: Art, replay: Load<Replay>, timeline: Load<Timeline>): LegendsState {
  if (replay.status === 'failed' || timeline.status === 'failed') {
    return 'unavailable'
  }

  if (replay.status === 'idle') {
    return art.state === 'queued' ? 'drawing' : 'unavailable'
  }

  if (replay.status === 'loaded' && timeline.status === 'loaded') {
    return 'ready'
  }

  return 'loading'
}

/** The legends before anything has loaded, as the server renders them. */
export function initialLegends(art: Art, playbackPath: string | null): Legends {
  const replay: Load<Replay> = manifestOf(art, playbackPath) ? { status: 'loading' } : { status: 'idle' }
  const timeline: Load<Timeline> = playbackPath ? { status: 'loading' } : { status: 'failed' }
  const state = legendsStateOf(art, replay, timeline)

  return { replay: null, timeline: null, track: null, state, isDownloading: replay.status === 'loading' }
}

/** Whether the players are drawn as their legends: the art and the timeline are in. Until then tokens stand in. */
export function areLegendsDrawn(legends: Legends): boolean {
  return legends.state === 'ready' && legends.replay !== null && legends.timeline !== null
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

// leaving the match aborts what it still loads, which isn't a failure
function reportUnlessAborted(what: string, error: unknown): void {
  if (!isAbort(error)) {
    console.error(`${what}:`, error)
  }
}

// a load's answer with the address it was for, so a new address reads as loading until its own answer is in
type Answer<Value> = { source: string; load: Load<Value> }

const idleLoad: Load<never> = { status: 'idle' }
const loadingLoad: Load<never> = { status: 'loading' }
const failedLoad: Load<never> = { status: 'failed' }

function loadFor<Value>(answer: Answer<Value> | null, source: string): Load<Value> {
  return answer?.source === source ? answer.load : loadingLoad
}

function useReplayArt(art: Art, playbackPath: string | null): Load<Replay> {
  const manifest = manifestOf(art, playbackPath)
  const manifestUrl = manifest?.manifestUrl ?? null
  const baseUrl = manifest?.baseUrl ?? null
  const { loadReplay } = useStageTools()
  const [answer, setAnswer] = useState<Answer<Replay> | null>(null)

  useEffect(() => {
    if (!manifestUrl || !baseUrl) {
      return
    }

    const controller = new AbortController()
    const answerWith = (load: Load<Replay>) => setAnswer({ source: manifestUrl, load })

    // a player whose art can't load draws as nothing while the others play on, so it's only reported
    const onMissing = (slot: string, error: Error) =>
      reportUnlessAborted(`load the art of player ${slot} at ${manifestUrl}`, error)

    loadReplay(manifestUrl, { baseUrl, signal: controller.signal, onMissing })
      .then((replay) => {
        if (controller.signal.aborted) {
          return
        }

        // art that fails after the first seconds could never be drawn, so the portraits play instead of waiting on it
        replay.loaded.catch((error: unknown) => {
          if (controller.signal.aborted) {
            return
          }

          reportUnlessAborted(`load the rest of the art at ${manifestUrl}`, error)
          answerWith(failedLoad)
        })

        answerWith({ status: 'loaded', value: replay })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }

        reportUnlessAborted(`load the art at ${manifestUrl}`, error)
        answerWith(failedLoad)
      })

    return () => controller.abort()
  }, [manifestUrl, baseUrl, loadReplay])

  if (!manifestUrl || !baseUrl) {
    return idleLoad
  }

  return loadFor(answer, manifestUrl)
}

function usePlaybackTimeline(playbackPath: string | null): Load<Timeline> {
  const [answer, setAnswer] = useState<Answer<Timeline> | null>(null)

  useEffect(() => {
    if (!playbackPath) {
      return
    }

    const controller = new AbortController()

    fetchPlaybackTimeline(playbackPath, controller.signal)
      .then((timeline) => {
        if (controller.signal.aborted) {
          return
        }

        setAnswer({ source: playbackPath, load: { status: 'loaded', value: timeline } })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }

        reportUnlessAborted(`load the playback timeline at ${playbackPath}`, error)
        setAnswer({ source: playbackPath, load: failedLoad })
      })

    return () => controller.abort()
  }, [playbackPath])

  if (!playbackPath) {
    return failedLoad
  }

  return loadFor(answer, playbackPath)
}

// the game's camera over the whole match, played once per match; an export without the level's bounds has none
function trackOf(replay: Replay | null, timeline: Timeline | null): CameraTrack | null {
  const bounds = replay?.manifest.cameraBounds

  if (!replay || !timeline || !bounds) {
    return null
  }

  return cameraTrack(timeline, bounds, { ...cameraOptions(replay.manifest), fps: framesPerSecond })
}

/** The match's legends and timeline, once the first seconds of the art can be drawn; the rest goes on loading after. */
export function useLegends(art: Art, playbackPath: string | null): Legends {
  const replayLoad = useReplayArt(art, playbackPath)
  const timelineLoad = usePlaybackTimeline(playbackPath)
  const replay = replayLoad.status === 'loaded' ? replayLoad.value : null
  const timeline = timelineLoad.status === 'loaded' ? timelineLoad.value : null
  const track = useMemo(() => trackOf(replay, timeline), [replay, timeline])
  const state = legendsStateOf(art, replayLoad, timelineLoad)

  return { replay, timeline, track, state, isDownloading: replayLoad.status === 'loading' }
}
