import type { GuildEntry } from '../../server/guild-board'
import { PlaceMove } from '../leaderboard/row/PlaceMove'
import type { GuildOrder } from './guild-board-search'
import { rankInWreath } from './guild-styles'
import { WeeklyRank } from './WeeklyRank'

function WeekMove({ rank, previousRank }: { rank: number; previousRank: number }) {
  const placesClimbed = previousRank - rank
  const places = Math.abs(placesClimbed)

  return (
    <span className="max-md:absolute max-md:inset-x-0 max-md:top-full max-md:-mt-0.5 max-md:flex max-md:justify-center">
      <PlaceMove
        placesClimbed={placesClimbed}
        title={`${placesClimbed > 0 ? 'Up' : 'Down'} ${places} ${places === 1 ? 'place' : 'places'} from the week before`}
        colourStyle={placesClimbed > 0 ? 'text-record-win' : 'text-record-loss'}
      />
    </span>
  )
}

// last week is the game's own ranking, with the wreath it puts around the rank of a top tier guild
export function GuildPlace({ guild, order }: { guild: GuildEntry; order: GuildOrder }) {
  const { place, tier, previousWeekRank } = guild
  const isWeekly = order === 'lastWeek'
  const wreathRank = isWeekly ? rankInWreath({ tier, weekRank: place }) : null

  return (
    <span className="relative flex items-center gap-2">
      <span className="flex w-14 justify-center">
        {wreathRank === null ? (
          <span className="numeric text-base font-medium text-soft">{place}</span>
        ) : (
          <WeeklyRank rank={wreathRank} />
        )}
      </span>
      {isWeekly && previousWeekRank !== null && <WeekMove rank={place} previousRank={previousWeekRank} />}
    </span>
  )
}
