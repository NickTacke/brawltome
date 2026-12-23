import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { PlayerLink } from '../guild/PlayerLink'
import { tierColour } from '../player/player-format'
import { playerLabel } from './account-model'
import type { DrawnLine } from './SeasonLines'
import type { EndMark } from './season-chart'
import { spreadEndMarks } from './season-chart'

const roomyFaceRem = 1.625
const tightFaceRem = 1.25
const mostRoomyFaces = 9
// a phone's plot is too low for the larger faces
const lowestRoomyPlotRem = 16
const faceGapRem = 0.1875
// before the plot is measured the faces are placed for the height a wide screen gives it
const assumedPlotRem = 26

type SeasonEndMarksProps = {
  lines: DrawnLine[]
  ownId: number | null
  plotHeightRem: number | null
  onHighlight: (brawlhallaId: number | null) => void
}

function lineEnds(lines: DrawnLine[]): EndMark[] {
  return lines.map(({ player, coordinates }) => ({ brawlhallaId: player.brawlhallaId, y: coordinates.at(-1)?.y ?? 0 }))
}

// eases from where the line ends to where its face found room
function leadPath(fromY: number, toY: number): string {
  return `M 0 ${fromY} C 55 ${fromY}, 45 ${toY}, 100 ${toY}`
}

// one face per line where it ends, so a line can be read without the list
export function SeasonEndMarks({ lines, ownId, plotHeightRem, onHighlight }: SeasonEndMarksProps) {
  const plotRem = plotHeightRem ?? assumedPlotRem
  const isTight = lines.length > mostRoomyFaces || plotRem < lowestRoomyPlotRem
  const faceRem = isTight ? tightFaceRem : roomyFaceRem
  const gapPercent = ((faceRem + faceGapRem) / plotRem) * 100
  const ends = lineEnds(lines)
  const spreadYById = new Map(spreadEndMarks(ends, gapPercent).map(({ brawlhallaId, y }) => [brawlhallaId, y]))

  return (
    <div className="absolute inset-y-0 left-full w-11">
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-y-0 left-0 h-full w-4"
        aria-hidden="true"
      >
        {lines.map(({ player, coordinates, weight }) => (
          <path
            key={player.brawlhallaId}
            d={leadPath(coordinates.at(-1)?.y ?? 0, spreadYById.get(player.brawlhallaId) ?? 0)}
            fill="none"
            stroke={tierColour(player.tier)}
            strokeOpacity={weight === 'dimmed' ? 0.1 : 0.4}
            strokeWidth="0.0625rem"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {lines.map(({ player, weight }) => (
        <div
          key={player.brawlhallaId}
          className={`absolute left-[1.125rem] -translate-y-1/2 transition-opacity ${weight === 'dimmed' ? 'opacity-30' : ''}`}
          style={{ top: `${spreadYById.get(player.brawlhallaId) ?? 0}%` }}
        >
          <PlayerLink playerId={player.brawlhallaId} className="block">
            <img
              src={legendAvatarUrl(player.legendNameKey)}
              alt={playerLabel(player)}
              onMouseEnter={() => onHighlight(player.brawlhallaId)}
              onMouseLeave={() => onHighlight(null)}
              className={`rounded-sm bg-raised object-cover object-top ${player.brawlhallaId === ownId ? 'ring-2 ring-strong' : ''}`}
              style={{ width: `${faceRem}rem`, height: `${faceRem}rem` }}
            />
          </PlayerLink>
        </div>
      ))}
    </div>
  )
}
