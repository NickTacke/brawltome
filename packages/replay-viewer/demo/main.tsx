import { StrictMode, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { ArtAdapter, OverlayName, PlayerInfo, ReplayTimelineInput } from '../src'
import { brawltomeArt, OVERLAY_NAMES, plainArt, ReplayViewer } from '../src'

// ?timeline=<url> plays another timeline (json, or gzipped json ending in .gz); ?overlays=trail,path,inputs turns
// overlays on; ?step=<n> starts there; ?play starts playing. ?art draws the match with BrawlTome's art instead of the
// plain figures: on its own it plays the 2v2 below, or ?art=<manifest url> pairs another match's art with ?timeline
const params = new URLSearchParams(window.location.search)
const startStep = params.has('step') ? Number(params.get('step')) : undefined

// a real public ranked 2v2 on Shadowscar Landing, four legends in non-default skins
const doubles = {
  timeline: '/doubles.timeline.json.gz',
  manifest:
    'https://art.brawltome.app/matches/a4a6a94b-036f-4375-92ec-dfde0645b839/main-ec5fa57-fbaaba32-411b-4c37-b658-c12d7439ebd3/manifest.json',
}

// the dev server proxies /art to the store, because the bucket answers brawltome.app alone
const store = '/art'

const artManifest = params.has('art') ? params.get('art') || doubles.manifest : null
const timelineUrl = params.get('timeline') ?? (artManifest ? doubles.timeline : '/duel.timeline.json.gz')

function isOverlayName(name: string): name is OverlayName {
  return OVERLAY_NAMES.some((overlay) => overlay === name)
}

const overlays = Object.fromEntries(
  (params.get('overlays') ?? '')
    .split(',')
    .filter(isOverlayName)
    .map((name) => [name, true]),
)

function artFor(manifestUrl: string | null): ArtAdapter {
  if (!manifestUrl) {
    return plainArt()
  }

  const path = new URL(manifestUrl, window.location.origin).pathname

  return brawltomeArt({ manifestUrl: `${store}${path}`, baseUrl: store })
}

async function loadTimeline(url: string): Promise<ReplayTimelineInput> {
  const response = await fetch(url)

  if (!response.ok || !response.body) {
    throw new Error(`load timeline ${url}: HTTP ${response.status}`)
  }

  const isGzip = url.endsWith('.gz') && response.headers.get('content-encoding') !== 'gzip'
  const body = isGzip ? response.body.pipeThrough(new DecompressionStream('gzip')) : response.body
  const parsed: unknown = await new Response(body).json()

  if (!isTimeline(parsed)) {
    throw new Error(`load timeline ${url}: not a replay api timeline`)
  }

  return parsed
}

// only the outer shape is checked, as the page trusts the file it was pointed at
function isTimeline(value: unknown): value is ReplayTimelineInput {
  return typeof value === 'object' && value !== null && 'state' in value && 'positions' in value && 'stepMs' in value
}

const playersOf = (timeline: ReplayTimelineInput): PlayerInfo[] =>
  timeline.state.map(({ slot }) => ({ slot, name: `Player ${slot}` }))

function Demo() {
  const [timeline, setTimeline] = useState<ReplayTimelineInput | null>(null)
  const [error, setError] = useState<string | null>(null)
  const art = useMemo(() => artFor(artManifest), [])

  useEffect(() => {
    loadTimeline(timelineUrl).then(setTimeline, (error_: unknown) => setError(String(error_)))
  }, [])

  if (error) {
    return <p>{error}</p>
  }

  if (!timeline) {
    return <p>Loading the timeline</p>
  }

  return (
    <ReplayViewer
      timeline={timeline}
      art={art}
      players={playersOf(timeline)}
      defaultStep={startStep}
      defaultPlaying={params.has('play')}
      defaultOverlays={overlays}
    />
  )
}

const root = document.getElementById('root')

if (root) {
  createRoot(root).render(
    <StrictMode>
      <Demo />
    </StrictMode>,
  )
}
