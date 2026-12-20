import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { OverlayName, ReplayTimelineInput } from '../src'
import { OVERLAY_NAMES, ReplayViewer } from '../src'

// ?timeline=<url> plays another timeline (json, or gzipped json ending in .gz); ?overlays=trail,path,inputs turns
// overlays on; ?step=<n> starts there; ?play starts playing
const params = new URLSearchParams(window.location.search)
const timelineUrl = params.get('timeline') ?? '/duel.timeline.json.gz'
const startStep = params.has('step') ? Number(params.get('step')) : undefined

function isOverlayName(name: string): name is OverlayName {
  return OVERLAY_NAMES.some((overlay) => overlay === name)
}

const overlays = Object.fromEntries(
  (params.get('overlays') ?? '')
    .split(',')
    .filter(isOverlayName)
    .map((name) => [name, true]),
)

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

function Demo() {
  const [timeline, setTimeline] = useState<ReplayTimelineInput | null>(null)
  const [error, setError] = useState<string | null>(null)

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
      players={[
        { slot: 1, name: 'Player A' },
        { slot: 2, name: 'Player B' },
      ]}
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
