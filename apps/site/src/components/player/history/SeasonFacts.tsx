import { formatGrouped, rankBanner, tierName, winPercent, winRateColour } from '../player-format'
import type { ChartLine } from './chart-lines'
import { hasGraph } from './chart-lines'

// the list is at its narrowest beside the graph on a laptop
export const seasonRow = 'flex h-14 w-full items-center gap-3 rounded-md px-2 text-left @min-[36rem]:@max-[50rem]:gap-2'

type SeasonFactsProps = { line: ChartLine; isBest: boolean }

// what a row says, for a screen reader
export function seasonWords({ line, isBest }: SeasonFactsProps): string {
  const { peak, tier, wins, games } = line.totals
  const reason = hasGraph(line) ? '' : ', no graph'

  return `${line.title}, ${isBest ? 'best ' : ''}peak ${formatGrouped(peak)}, ${tierName(tier)}, ${wins} won and ${games - wins} lost, ${winPercent(wins, games).toFixed(1)}%${reason}`
}

function Peak({ line: { title, totals }, isBest }: SeasonFactsProps) {
  return (
    <span className="numeric w-28 shrink-0 @min-[36rem]:@max-[50rem]:w-24">
      <span className="block text-xs font-semibold whitespace-nowrap text-soft">
        {title}
        {isBest && <span className="text-strong"> · Best</span>}
      </span>
      <span className="block text-lg leading-6 font-bold tracking-tight text-strong">
        {formatGrouped(totals.peak)} <span className="text-xs font-semibold tracking-normal text-soft">peak</span>
      </span>
    </span>
  )
}

// how a season went: its best Elo and what was won
export function SeasonFacts({ line, isBest }: SeasonFactsProps) {
  const { tier, wins, games } = line.totals
  const percent = winPercent(wins, games)

  return (
    <>
      <img src={rankBanner(tier)} alt={tierName(tier)} className="h-11 w-8 shrink-0 object-contain" />
      <Peak line={line} isBest={isBest} />
      <span className="numeric min-w-0 flex-1 whitespace-nowrap">
        <span className="block text-xs font-semibold text-soft @min-[36rem]:@max-[50rem]:text-[0.6875rem]">
          {formatGrouped(wins)}W {formatGrouped(games - wins)}L{' '}
        </span>
        <span className={`block text-sm leading-6 font-bold ${winRateColour(percent)}`}>{percent.toFixed(1)}%</span>
      </span>
    </>
  )
}
