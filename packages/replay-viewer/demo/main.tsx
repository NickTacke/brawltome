import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { ArtAdapter, OverlayName, PlayerInfo, ReplayTimelineInput } from '../src'
import { brawltomeArt, OVERLAY_NAMES, plainArt, ReplayViewer } from '../src'

// ?timeline=<url> plays another timeline (json, or gzipped json ending in .gz); ?overlays=trail,path,inputs turns
// overlays on; ?step=<n> starts there; ?play starts playing. ?art draws the match with BrawlTome's art instead of the
// plain figures: on its own it plays the 2v2 below, or ?art=<manifest url> pairs another match's art with ?timeline
const params = new URLSearchParams(window.location.search)
const startStep = params.has('step') ? Number(params.get('step')) : undefined

const duel = {
  timeline: '/duel.timeline.json.gz',
  about:
    "A ranked 1v1 on Demon Island, drawn with the built-in plain art. Add ?art for a ranked 2v2 in BrawlTome's own art.",
}

// a real public ranked 2v2 on Shadowscar Landing, four legends in non-default skins
const doubles = {
  match: 'a4a6a94b-036f-4375-92ec-dfde0645b839',
  timeline: '/doubles.timeline.json.gz',
  about:
    "A ranked 2v2 on Shadowscar Landing, drawn with BrawlTome's own art. Drop ?art for a ranked 1v1 in the built-in plain art.",
}

// the dev server proxies both, because the art store and the site answer brawltome.app alone
const store = '/art'
const site = '/site'

const wantsArt = params.has('art')
const timelineUrl = params.get('timeline') ?? (wantsArt ? doubles.timeline : duel.timeline)

function isOverlayName(name: string): name is OverlayName {
  return OVERLAY_NAMES.some((overlay) => overlay === name)
}

const overlays = Object.fromEntries(
  (params.get('overlays') ?? '')
    .split(',')
    .filter(isOverlayName)
    .map((name) => [name, true]),
)

// where the art store keeps a match's manifest, as the match page links to it
const manifestInPage = /https:\/\/art\.brawltome\.app(\/matches\/[\w-]+\/[\w-]+\/manifest\.json)/

// read off the match page rather than written down here, so the demo keeps up with the match's latest export
async function manifestPathOf(matchId: string): Promise<string> {
  const response = await fetch(`${site}/match/${matchId}`)

  if (!response.ok) {
    throw new Error(`load the page of match ${matchId}: HTTP ${response.status}`)
  }

  const found = manifestInPage.exec(await response.text())

  if (!found) {
    throw new Error(`the page of match ${matchId} links to no art`)
  }

  return found[1]
}

async function artFor(): Promise<ArtAdapter> {
  if (!wantsArt) {
    return plainArt()
  }

  const given = params.get('art')
  const path = given ? new URL(given, window.location.origin).pathname : await manifestPathOf(doubles.match)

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

type Match = { timeline: ReplayTimelineInput; art: ArtAdapter }

async function loadMatch(): Promise<Match> {
  const [timeline, art] = await Promise.all([loadTimeline(timelineUrl), artFor()])

  return { timeline, art }
}

function Demo() {
  const [match, setMatch] = useState<Match | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadMatch().then(setMatch, (error_: unknown) => setError(String(error_)))
  }, [])

  if (error) {
    return <p>{error}</p>
  }

  if (!match) {
    return <p>Loading the match</p>
  }

  return (
    <ReplayViewer
      timeline={match.timeline}
      art={match.art}
      players={playersOf(match.timeline)}
      defaultStep={startStep}
      defaultPlaying={params.has('play')}
      defaultOverlays={overlays}
    />
  )
}

const about = document.getElementById('about')

if (about) {
  about.textContent = wantsArt ? doubles.about : duel.about
}

const root = document.getElementById('root')

if (root) {
  createRoot(root).render(
    <StrictMode>
      <Demo />
    </StrictMode>,
  )
}
