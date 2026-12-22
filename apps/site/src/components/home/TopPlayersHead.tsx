import { columnLabel } from '../player/player-styles'
import { recordColumnStyle, topPlayersGridStyle, winRateColumnStyle } from './top-columns'

const numberLabel = `${columnLabel} text-right!`

export function TopPlayersHead({ isTeams }: { isTeams: boolean }) {
  return (
    <tr className={`h-10 ${topPlayersGridStyle}`}>
      <th scope="col" className={`w-(--place-number) ${numberLabel}`}>
        #
      </th>
      <th scope="col" className={columnLabel}>
        {isTeams ? 'Team' : 'Player'}
      </th>
      <th scope="col" className={numberLabel}>
        {/* a tablet has no room for the peak */}
        <span className="max-lg:hidden">Current / Peak</span>
        <span className="lg:hidden">Elo</span>
      </th>
      <th scope="col" className={numberLabel}>
        24 h
      </th>
      <th scope="col" className={`${numberLabel} ${recordColumnStyle}`}>
        Record
      </th>
      <th scope="col" className={`${numberLabel} ${winRateColumnStyle}`}>
        Win rate
      </th>
    </tr>
  )
}
