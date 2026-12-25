import type { StringSoFar } from '@brawltome/game-player'
import { inputName } from '@brawltome/game-player'

// the string so far, with how long they were free before a hit that wasn't true
export function StringLine({ string }: { string: StringSoFar | null }) {
  const hits = string?.hits ?? []

  return (
    <p className="numeric mt-1 min-h-9 content-center text-body text-text" role="status">
      {hits.map((hit, index) => (
        <span key={hit.at}>
          {index > 0 && <span className="text-soft"> → </span>}
          <span className="font-semibold text-strong">{inputName(hit.move)}</span>
          {!hit.isTrue && <span className="text-record-loss"> (free for {hit.freeSteps} frames)</span>}
        </span>
      ))}
      {string && <span className="ml-3 text-soft">{`${string.damage} damage, up to ${string.totalDamage}%`}</span>}
    </p>
  )
}
