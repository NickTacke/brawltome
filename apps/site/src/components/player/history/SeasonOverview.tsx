import { formatGrouped } from '../player-format'
import { lastPoint } from '../rating-seasons'
import { changeColour, signed } from './change-look'
import type { ChartLine } from './chart-lines'
import { partnerName } from './chart-lines'
import { partLabel, playedStretch } from './chart-parts'

// what the graph under it shows. a season's first games can be from before we saw it, so it counts from the first reading
export function SeasonOverview({ line: { points, partner } }: { line: ChartLine }) {
  const first = points[0].rating
  const last = lastPoint(points).rating
  const stretch = playedStretch(points)

  return (
    <p className="numeric mt-2 flex gap-x-5 text-[0.8125rem] leading-5 whitespace-nowrap text-soft @max-[36rem]:flex-col">
      <span>
        <span className="font-bold text-strong">{formatGrouped(first)}</span> to{' '}
        <span className="font-bold text-strong">{formatGrouped(last)}</span> Elo{' '}
        <span className={`ml-1 font-bold ${changeColour(last - first)}`}>{signed(last - first)}</span>
      </span>{' '}
      {stretch && (
        <span>
          {formatGrouped(stretch.games)} {stretch.games === 1 ? 'game' : 'games'}, {partLabel(stretch)}
        </span>
      )}
      {partner && <span className="hidden truncate @max-[36rem]:block">With {partnerName(partner)}</span>}
    </p>
  )
}
