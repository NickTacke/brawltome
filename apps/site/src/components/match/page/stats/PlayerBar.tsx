import type { MatchPlayer } from '../../match-players'
import { PlayerSwitch } from './PlayerSwitch'
import { pageSides } from './page-sides'

type PlayerBarProps = { players: MatchPlayer[]; picked: MatchPlayer; onPick: (slot: number) => void }

// whose numbers the sections under it show. it stays at the top of the window while they pass, so the pick is made
// once and can be changed anywhere
export function PlayerBar(props: PlayerBarProps) {
  return (
    <div className={`sticky top-0 z-20 border-y border-line/50 bg-ink py-2 ${pageSides}`}>
      {/* the first name lines up with the titles below, not its button */}
      <div className="-ml-2.5">
        <PlayerSwitch {...props} />
      </div>
    </div>
  )
}
