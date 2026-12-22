import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { OverlayName, ReplayAnswer, ReplayFailureReason, ReplayMarker, ReplayMatchInput } from '../src'
import { OVERLAY_NAMES, ReplayViewer } from '../src'
import { readReplayAnswer } from '../src/source/replay-answer'

// ?match=duel plays the 1v1 instead of the 2v2. ?wait=<seconds> has the route answer drawing that long first.
// ?state=parsing|drawing|failed|missing|broken shows a replay that can't play; ?reason=<failure reason> picks the
// failure, and ?early gives a drawing or failed replay its timeline, which plays it before its art.
// ?overlays=trail,path,inputs turns overlays on, ?step=<n> starts there and ?play starts playing.
// ?markers=3000:Opening,5200:Edgeguard:green marks steps on the track. ?page puts a block of page content in the
// frame, ?buttons a button of the page's own, and ?theme=cream gives the viewer a page's colours
const params = new URLSearchParams(window.location.search)
const name = params.get('match') === 'duel' ? 'duel' : 'doubles'
const state = params.get('state')

const abouts = {
  doubles: 'A ranked 2v2 on Shadowscar Landing. Add ?match=duel for a 1v1.',
  duel: 'A ranked 1v1 on Small Fortress of Wolves. Drop ?match=duel for a 2v2.',
}

function isOverlayName(value: string): value is OverlayName {
  return OVERLAY_NAMES.some((overlay) => overlay === value)
}

const overlays = Object.fromEntries(
  (params.get('overlays') ?? '')
    .split(',')
    .filter(isOverlayName)
    .map((overlay) => [overlay, true]),
)

function markerOf(written: string, index: number): ReplayMarker {
  const [step, label, color] = written.split(':')

  return { id: String(index), step: Number(step), label, color }
}

const markers = (params.get('markers') ?? '').split(',').filter(Boolean).map(markerOf)

const failureReasons: readonly ReplayFailureReason[] = [
  'patch-not-supported',
  'parse-failed',
  'expired',
  'no-timeline',
  'no-art',
  'art-failed',
]

function failureReasonOf(value: string | null): ReplayFailureReason {
  return failureReasons.find((reason) => reason === value) ?? 'art-failed'
}

function srcOf(): string {
  if (state === 'missing') {
    return '/replay/missing'
  }

  if (state === 'broken') {
    return '/replay/broken'
  }

  const waitSec = Number(params.get('wait') ?? 0)

  return waitSec > 0 ? `/replay/${name}?readyAt=${Date.now() + waitSec * 1000}` : `/replay/${name}`
}

// where an art manifest says the match's map file is
function mapFileIn(manifest: unknown): string | undefined {
  const map = typeof manifest === 'object' && manifest !== null && 'map' in manifest ? manifest.map : undefined
  const layout = typeof map === 'object' && map !== null && 'layout' in map ? map.layout : undefined

  return typeof layout === 'string' ? layout : undefined
}

// the match with its map's own file, read from the art's manifest, which draws the level before the art
async function withMap(ready: Extract<ReplayAnswer, { state: 'ready' }>): Promise<ReplayMatchInput> {
  const response = await fetch(ready.art.manifestUrl)
  const layout = mapFileIn(await response.json())

  return { ...ready.match, map: layout ? { url: layout, baseUrl: ready.art.baseUrl } : null }
}

// a replay that stays in one state, built from the fixture's match
async function stuckAnswer(wanted: string): Promise<ReplayAnswer> {
  const response = await fetch(`/replay/${name}`)
  const ready = readReplayAnswer(await response.json())

  if (ready?.state !== 'ready') {
    throw new Error(`the ${name} fixture is not a ready replay`)
  }

  const reason = failureReasonOf(params.get('reason'))

  if (wanted === 'parsing') {
    return { state: 'parsing', id: ready.id }
  }

  const early = params.has('early') ? { timeline: ready.timeline, match: await withMap(ready) } : {}

  if (wanted === 'failed') {
    return { state: 'failed', id: ready.id, reason, match: ready.match, ...early }
  }

  return { state: 'drawing', id: ready.id, match: ready.match, ...early }
}

// stands in for what a page puts under the bar, such as notes on the moment shown
function PageBlock() {
  return (
    <div style={{ padding: 12 }}>
      <button type="button">Watch the KO</button>
    </div>
  )
}

function PageButtons() {
  return (
    <div style={{ padding: 12 }}>
      <button type="button">Watch the KO</button>
    </div>
  )
}

function pageContent() {
  if (params.has('buttons')) {
    return <PageButtons />
  }

  return params.has('page') ? <PageBlock /> : undefined
}

const isStuck = state === 'parsing' || state === 'drawing' || state === 'failed'

function Demo() {
  const [stuck, setStuck] = useState<ReplayAnswer | null>(null)
  const [activeMarker, setActiveMarker] = useState<string>()

  useEffect(() => {
    if (state && isStuck) {
      void stuckAnswer(state).then(setStuck)
    }
  }, [])

  const view = {
    defaultStep: params.has('step') ? Number(params.get('step')) : undefined,
    defaultPlaying: params.has('play'),
    defaultOverlays: overlays,
    markers,
    activeMarker,
    onMarkerSelect: setActiveMarker,
    children: pageContent(),
    className: params.get('theme') ?? undefined,
    // the stills are taken once the art is there
    onArtStateChange: (artState: string) => {
      document.body.dataset.art = artState
    },
  }

  if (isStuck) {
    return stuck ? <ReplayViewer replay={stuck} {...view} /> : null
  }

  return <ReplayViewer src={srcOf()} {...view} />
}

const about = document.getElementById('about')

if (about) {
  about.textContent = abouts[name]
}

const root = document.getElementById('root')

if (root) {
  createRoot(root).render(
    <StrictMode>
      <Demo />
    </StrictMode>,
  )
}
