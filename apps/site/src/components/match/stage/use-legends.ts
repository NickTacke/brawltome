import type { MatchDetailContract } from '@brawltome/contracts'
import type { CameraTrack, Replay, Timeline } from '@brawltome/replay-player'
import { cameraOptions, cameraTrack } from '@brawltome/replay-player'
import { useEffect, useMemo, useState } from 'react'
import { fetchPlaybackTimeline } from './playback-timeline'
import { useStageTools } from './stage-tools'

// the timeline loads whatever the art's state, as the stand-in tokens play from it too

type Art = MatchDetailContract['art']

// drawing means the replay worker hasn't exported the match's art yet
export type LegendsState = 'drawing' | 'loading' | 'ready' | 'unavailable'

export type Legends = {
  replay: Replay | null
  timeline: Timeline | null
  track: CameraTrack | null
  state: LegendsState
  // false while the art is still being exported
  isDownloading: boolean
}

type Load<Value> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'loaded'; value: Value }
  | { status: 'failed' }

// one frame per display refresh on most screens, and the game's camera updates once per drawn frame
const framesPerSecond = 60

// a queued or failed export keeps the last good manifest; without a timeline nothing could play the art, so none is
// downloaded
function manifestOf(art: Art, playbackPath: string | null): { manifestUrl: string; baseUrl: string } | null {
  if (!playbackPath || !art.manifestUrl || !art.baseUrl) {
    return null
  }

  return { manifestUrl: art.manifestUrl, baseUrl: art.baseUrl }
}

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

// as the server renders them
export function initialLegends(art: Art, playbackPath: string | null): Legends {
  const replay: Load<Replay> = manifestOf(art, playbackPath) ? { status: 'loading' } : { status: 'idle' }
  const timeline: Load<Timeline> = playbackPath ? { status: 'loading' } : { status: 'failed' }
  const state = legendsStateOf(art, replay, timeline)

  return { replay: null, timeline: null, track: null, state, isDownloading: replay.status === 'loading' }
}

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

// tagged with its address, so a new address reads as loading until its own answer is in
type Answer<Value> = { source: string; load: Load<Value> }

const idleLoad: Load<never> = { status: 'idle' }
const loadingLoad: Load<never> = { status: 'loading' }
const failedLoad: Load<never> = { status: 'failed' }

function loadFor<Value>(answer: Answer<Value> | null, source: string): Load<Value> {
  return answer?.source === source ? answer.load : loadingLoad
}

// art moved to a new base address is new art too, so both addresses tag its answer
function artSourceOf(manifestUrl: string, baseUrl: string): string {
  return JSON.stringify([manifestUrl, baseUrl])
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
    const source = artSourceOf(manifestUrl, baseUrl)
    const answerWith = (load: Load<Replay>) => setAnswer({ source, load })

    // a player whose art can't load draws as nothing while the others play on
    const onMissing = (slot: string, error: Error) =>
      reportUnlessAborted(`load the art of player ${slot} at ${manifestUrl}`, error)

    loadReplay(manifestUrl, { baseUrl, signal: controller.signal, onMissing })
      .then((replay) => {
        if (controller.signal.aborted) {
          return
        }

        // art that fails after the first seconds could never be drawn, so the portraits play instead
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

  return loadFor(answer, artSourceOf(manifestUrl, baseUrl))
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

// an export without the level's bounds has no camera track
function trackOf(replay: Replay | null, timeline: Timeline | null): CameraTrack | null {
  const bounds = replay?.manifest.cameraBounds

  if (!replay || !timeline || !bounds) {
    return null
  }

  return cameraTrack(timeline, bounds, { ...cameraOptions(replay.manifest), fps: framesPerSecond })
}

// ready once the first seconds of the art can be drawn; the rest keeps loading after
export function useLegends(art: Art, playbackPath: string | null): Legends {
  const replayLoad = useReplayArt(art, playbackPath)
  const timelineLoad = usePlaybackTimeline(playbackPath)
  const replay = replayLoad.status === 'loaded' ? replayLoad.value : null
  const timeline = timelineLoad.status === 'loaded' ? timelineLoad.value : null
  const track = useMemo(() => trackOf(replay, timeline), [replay, timeline])
  const state = legendsStateOf(art, replayLoad, timelineLoad)

  return { replay, timeline, track, state, isDownloading: replayLoad.status === 'loading' }
}
