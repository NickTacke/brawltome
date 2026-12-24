import type { GuildStanding } from '../../server/guild-board'
import { PlaceMove } from '../leaderboard/row/PlaceMove'
import type { GuildOrder } from './guild-board-search'
import { rankInWreath } from './guild-styles'
import { RepeatedGuildLink } from './RepeatedGuildLink'
import { WeeklyRank } from './WeeklyRank'

type WeekMoveProps = { guildId: number; rank: number; previousRank: number }

function WeekMove({ guildId, rank, previousRank }: WeekMoveProps) {
  const placesClimbed = previousRank - rank

  if (placesClimbed === 0) {
    return null
  }

  const places = Math.abs(placesClimbed)
  const move = `${placesClimbed > 0 ? 'Up' : 'Down'} ${places} ${places === 1 ? 'place' : 'places'} from the week before`

  return (
    <span className="max-md:absolute max-md:inset-x-0 max-md:top-full max-md:-mt-0.5 max-md:flex max-md:justify-center">
      <span className="sr-only">{move}</span>
      <RepeatedGuildLink guildId={guildId}>
        <PlaceMove
          placesClimbed={placesClimbed}
          title={move}
          colourStyle={placesClimbed > 0 ? 'text-record-win' : 'text-record-loss'}
        />
      </RepeatedGuildLink>
    </span>
  )
}

// last week is the game's own ranking, with the wreath it puts around the rank of a top tier guild
export function GuildPlace({ standing, order }: { standing: GuildStanding; order: GuildOrder }) {
  const { place, guild } = standing
  const { previousRank } = guild.lastWeek
  const isWeekly = order === 'lastWeek'
  const wreathRank = isWeekly ? rankInWreath({ tier: guild.tier, weekRank: place }) : null

  return (
    <span className="relative flex items-center gap-2">
      <span className="flex w-14 justify-center">
        {wreathRank === null ? (
          <span className="numeric text-base font-medium text-soft">{place}</span>
        ) : (
          <WeeklyRank rank={wreathRank} />
        )}
      </span>
      {isWeekly && previousRank !== null && <WeekMove guildId={guild.id} rank={place} previousRank={previousRank} />}
    </span>
  )
}
