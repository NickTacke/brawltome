import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { PlayerLink } from '../guild/PlayerLink'
import { playerLabel } from './account-model'
import { faceOutline } from './line-styles'
import type { DrawnLine } from './SeasonLines'
import type { EndMark } from './season-chart'
import { spreadEndMarks } from './season-chart'

const roomyFaceRem = 1.75
const tightFaceRem = 1.25
const faceGapRem = 0.375
// before the plot is measured the faces are placed for the height a wide screen gives it
const assumedPlotRem = 26

type SeasonEndMarksProps = {
  lines: DrawnLine[]
  plotHeightRem: number | null
  onHighlight: (brawlhallaId: number | null) => void
}

function lineEnds(lines: DrawnLine[]): EndMark[] {
  return lines.map(({ player, coordinates }) => ({ brawlhallaId: player.brawlhallaId, y: coordinates.at(-1)?.y ?? 0 }))
}

// eases from where the line ends to where its face found room, thinner than a line so it isn't read as rating
function leadPath(fromY: number, toY: number): string {
  return `M 0 ${fromY} C 55 ${fromY}, 45 ${toY}, 100 ${toY}`
}

function Leads({ lines, spreadYById }: { lines: DrawnLine[]; spreadYById: Map<number, number> }) {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-y-0 left-0 h-full w-5 overflow-visible"
      aria-hidden="true"
    >
      {lines.map(({ player, coordinates, weight }) => (
        <path
          key={player.brawlhallaId}
          d={leadPath(coordinates.at(-1)?.y ?? 0, spreadYById.get(player.brawlhallaId) ?? 0)}
          fill="none"
          stroke={player.line.colour}
          strokeOpacity={weight === 'dimmed' ? 0.1 : 0.55}
          strokeWidth="0.0625rem"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  )
}

// one face per line where it ends, framed in the line's colour, so a line can be read without the list
export function SeasonEndMarks({ lines, plotHeightRem, onHighlight }: SeasonEndMarksProps) {
  const plotRem = plotHeightRem ?? assumedPlotRem
  const hasRoom = lines.length * (roomyFaceRem + faceGapRem) <= plotRem
  const faceRem = hasRoom ? roomyFaceRem : tightFaceRem
  const gapPercent = ((faceRem + faceGapRem) / plotRem) * 100

  const spreadYById = new Map(
    spreadEndMarks(lineEnds(lines), gapPercent).map(({ brawlhallaId, y }) => [brawlhallaId, y]),
  )

  return (
    <div className="absolute inset-y-0 left-full w-12">
      <Leads lines={lines} spreadYById={spreadYById} />
      {lines.map(({ player, weight }) => (
        <div
          key={player.brawlhallaId}
          className={`absolute left-[1.375rem] -translate-y-1/2 transition-opacity ${weight === 'dimmed' ? 'opacity-30' : ''}`}
          style={{ top: `${spreadYById.get(player.brawlhallaId) ?? 0}%` }}
          onMouseEnter={() => onHighlight(player.brawlhallaId)}
          onMouseLeave={() => onHighlight(null)}
          onFocus={() => onHighlight(player.brawlhallaId)}
          onBlur={() => onHighlight(null)}
        >
          <PlayerLink playerId={player.brawlhallaId} className="block rounded-sm">
            <img
              src={legendAvatarUrl(player.legendNameKey, player.lastSkinId)}
              alt={playerLabel(player)}
              className="rounded-sm bg-raised object-cover object-top"
              style={{
                width: `${faceRem}rem`,
                height: `${faceRem}rem`,
                outline: faceOutline(player.line),
              }}
            />
          </PlayerLink>
        </div>
      ))}
    </div>
  )
}
