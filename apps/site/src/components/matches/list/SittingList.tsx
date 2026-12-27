import type { ListMatch } from '../matches-model'
import { SittingSection } from './SittingSection'
import { sittingsOf } from './sittings'
import { useKeptKeys } from './use-kept-keys'

type SittingListProps = {
  matches: ListMatch[]
  // the list they were taken from, when it has others too
  listed?: ListMatch[]
  now: Date
  // more matches wait behind Show more, so the sittings at the end may not be whole
  isCut: boolean
  // how often the visitor asked for more
  showMoreCount: number
}

// matches by the players who keep coming back in them, the latest played first
export function SittingList({ matches, listed, now, isCut, showMoreCount }: SittingListProps) {
  const sittings = sittingsOf(matches, isCut, listed)
  const keys = useKeptKeys(sittings)

  return (
    <>
      {sittings.map((sitting, index) => (
        <SittingSection
          key={keys[index]}
          id={`sitting-${keys[index]}`}
          sitting={sitting}
          now={now}
          showMoreCount={showMoreCount}
        />
      ))}
    </>
  )
}
