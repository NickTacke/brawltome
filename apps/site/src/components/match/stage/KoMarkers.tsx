import type { StageBox, StageKo } from '@brawltome/contracts'
import { slotColour } from '../match-styles'
import { KoArrow } from './KoArrow'
import type { Camera } from './play-camera'
import { inFrame } from './play-camera'

const koMarkerMs = 1800
// shares of the frame, so the whole marker shows
const edgeMargin = { x: 0.015, y: 0.025 }

type FrameSpot = { x: number; y: number }

// degrees from a triangle pointing up
function turnOf(ko: StageKo): number {
  if (ko.y <= 0) {
    return 0
  }

  if (ko.x >= 1) {
    return 90
  }

  return ko.y >= 1 ? 180 : 270
}

function keptInside(share: number, margin: number): number {
  return Math.min(Math.max(share, margin), 1 - margin)
}

// a KO's spot is already where the game draws its burst, kept inside the camera bounds (`TrailEffect._-DK` in 11.00);
// the game also keeps it above Shrek's Muddy Swamp's mud line, which the stage data lacks
export function koSpotInFrame(ko: StageKo, box: StageBox, camera: Camera): FrameSpot {
  const burst = inFrame(ko, box, camera)

  return { x: keptInside(burst.x, edgeMargin.x), y: keptInside(burst.y, edgeMargin.y) }
}

function KoMarker({ ko, spot }: { ko: StageKo; spot: FrameSpot }) {
  return (
    <span
      data-ko-marker
      className="pointer-events-none absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
      style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }}
    >
      <KoArrow colour={slotColour(ko.victim)} turnDeg={turnOf(ko)} className="size-4" />
    </span>
  )
}

type KoMarkersProps = { kos: StageKo[]; box: StageBox; camera: Camera; timeMs: number }

// laid out on the frame, unlike the hit flashes, so it stays inside it when the camera has the KO on its edge or past it
export function KoMarkers({ kos, box, camera, timeMs }: KoMarkersProps) {
  const recentKos = kos.filter((ko) => timeMs >= ko.timeMs && timeMs - ko.timeMs < koMarkerMs)

  return (
    <>
      {recentKos.map((ko) => (
        <KoMarker key={`${ko.victim}-${ko.timeMs}`} ko={ko} spot={koSpotInFrame(ko, box, camera)} />
      ))}
    </>
  )
}
