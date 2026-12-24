import { Link } from '@tanstack/react-router'
import { lossGround, winGround } from '../../matches/list/result-ground'
import type { EsportsSet } from './esports-format'

type Opponent = EsportsSet['opponents'][number]

const nameLine = 'block w-full truncate'

// brawltools can't tie every opponent to an account, and those stay plain text
function OpponentName({ opponent: { brawlhallaId, name } }: { opponent: Opponent }) {
  if (brawlhallaId === null) {
    return (
      <span title={name} className={nameLine}>
        {name}
      </span>
    )
  }

  return (
    <Link
      to="/player/$id"
      params={{ id: String(brawlhallaId) }}
      title={name}
      className={`${nameLine} transition-colors hover:text-primary`}
    >
      {name}
    </Link>
  )
}

function SetCell({ set: { isWin, score, opponents } }: { set: EsportsSet }) {
  const look = isWin ? `${winGround} text-record-win` : `${lossGround} text-record-loss`

  return (
    <li className="min-w-0 text-center">
      <span className={`numeric flex h-9 items-center justify-center rounded-[3px] text-base font-bold ${look}`}>
        <span className="sr-only">{isWin ? 'Won ' : 'Lost '}</span>
        {score.replace('-', '–')}
      </span>
      <span className="mt-1.5 block px-1 text-[0.8125rem] leading-snug font-medium text-text">
        {opponents.map((opponent) => (
          <OpponentName key={`${opponent.name}-${opponent.brawlhallaId}`} opponent={opponent} />
        ))}
      </span>
    </li>
  )
}

// a run in the order it was played
export function RunStrip({ sets }: { sets: EsportsSet[] }) {
  return (
    <ol
      aria-label="Sets"
      className="grid grid-cols-[repeat(auto-fill,minmax(6.6rem,1fr))] gap-x-1 gap-y-3 pt-2 pb-5 @min-[60rem]:grid-cols-10"
    >
      {sets.map((set) => (
        <SetCell key={set.id} set={set} />
      ))}
    </ol>
  )
}
