import type { StringSoFar } from '@brawltome/game-player'
import { MoveChip } from './MoveChip'

// the string so far, with how long they were free before a hit that wasn't true
export function StringLine({ string }: { string: StringSoFar | null }) {
  const hits = string?.hits ?? []

  return (
    <p className="numeric mt-1 flex min-h-9 flex-wrap items-center gap-1 text-sm" role="status">
      {hits.map((hit) => (
        <span key={hit.at} className="flex items-center gap-1">
          <MoveChip move={hit.move} />
          {!hit.isTrue && <span className="mr-2 ml-1 text-record-loss">{`free for ${hit.freeSteps} frames`}</span>}
        </span>
      ))}
      {string && <span className="ml-2 text-soft">{`${string.damage} damage, up to ${string.totalDamage}%`}</span>}
    </p>
  )
}
