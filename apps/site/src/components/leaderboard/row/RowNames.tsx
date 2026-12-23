import { Link } from '@tanstack/react-router'
import { fixEncoding } from '../../../lib'
import type { EntryPlayer } from '../../home/entry-players'
import { aboveRowLinkStyle, rowLinkStyle } from '../../table-styles'
import { ValhallanStar } from './ValhallanStar'

const stackedTeamStyle = 'text-[0.9375rem] leading-[1.15rem]'
// without a box of their own on a shared line, so half of it is half of the cell and not half of the two names
const teamStyle = 'max-2xl:text-[0.9375rem] max-2xl:leading-[1.15rem] 2xl:contents'

type RowNamesProps = {
  players: EntryPlayer[]
  isValhallan: boolean
  // in half a page two names never fit beside each other
  isStacked?: boolean
}

// the first player's link covers the whole row, a teammate's name keeps its own.
// two names share a line only where there is room for both, and there only the longer one gives way
export function RowNames({ players, isValhallan, isStacked = false }: RowNamesProps) {
  const isTeam = players.length > 1
  const isSharingLine = isTeam && !isStacked
  const namesStyle = isStacked ? stackedTeamStyle : teamStyle
  const [shortest] = players.toSorted((left, right) => left.name.length - right.name.length)

  return (
    <span className="flex min-w-0 items-center gap-1.5 text-base font-semibold text-strong">
      <span className={`flex min-w-0 flex-col ${isTeam ? namesStyle : ''}`}>
        {players.map((player, index) => (
          <span
            key={`${player.brawlhallaId}-${player.name}`}
            className={`flex min-w-0 gap-1.5 ${isSharingLine && player === shortest ? '2xl:max-w-1/2 2xl:shrink-0' : ''}`}
          >
            {isSharingLine && index > 0 && <span className="text-soft max-2xl:hidden">&</span>}
            {/* a page has fifty rows, and each preloaded player page is six internal reads */}
            <Link
              to="/player/$id"
              params={{ id: String(player.brawlhallaId) }}
              preload={false}
              title={fixEncoding(player.name)}
              className={`truncate transition-colors hover:text-primary ${index === 0 ? rowLinkStyle : aboveRowLinkStyle}`}
            >
              {fixEncoding(player.name)}
            </Link>
          </span>
        ))}
      </span>
      {isValhallan && <ValhallanStar />}
    </span>
  )
}
