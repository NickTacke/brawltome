import type { FoundTally, ListMatch } from '../matches-model'
import { agoMarksOf } from './ago-marks'
import { ListSection } from './ListSection'
import { lineOf } from './line-of'
import { MatchLine } from './MatchLine'

type FoundListProps = {
  matches: ListMatch[]
  // of everything the search found with them in it, also what is still behind Show more
  found: FoundTally
  yourId: number
  now: Date
}

// the visitor's own matches a search found. they are from many evenings, so they stand as one run
export function FoundList({ matches, found, yourId, now }: FoundListProps) {
  const { games, wins, draws, unranked = 0 } = found
  const counted = games - unranked
  const agoMarks = agoMarksOf(matches, now)

  return (
    <ListSection
      id="found-matches"
      title={games === 1 ? '1 match' : `${games} matches`}
      // one match has its result on its own line
      record={counted < 2 ? null : { wins, losses: counted - wins - draws, unranked }}
    >
      <ul>
        {matches.map((match, place) => (
          <MatchLine key={match.id} line={lineOf(match, yourId)} playerId={yourId} mark={agoMarks[place]} />
        ))}
      </ul>
    </ListSection>
  )
}
