import type { Ref } from 'react'
import { MoveChip } from '../MoveChip'
import { freeText, stunRunsOf } from './stun-runs'

type StunBarProps = {
  // the first move and the last
  moves: [string, string]
  stun: boolean[]
  // where the moment is, which moves with its pictures
  markerRef: Ref<HTMLSpanElement>
}

// from the first hit to the second: filled while they were stunned, open where they could do something
export function StunBar({ moves: [first, second], stun, markerRef }: StunBarProps) {
  const runs = stunRunsOf(stun)
  const free = runs.filter(({ isFree }) => isFree)
  const placed = runs.map((run, index) => ({ ...run, id: `${index} ${run.steps}` }))

  return (
    <div className="flex items-start gap-3">
      <MoveChip move={first} />
      <div className="min-w-0 flex-1 text-sm">
        <div
          className="relative flex h-6 items-center"
          role="img"
          aria-label={free.map(({ steps }) => freeText(steps)).join(', ') || 'stunned all the way'}
        >
          {placed.map(({ id, isFree, steps }) => (
            <span
              key={id}
              data-free={isFree}
              style={{ flexGrow: steps }}
              className={`h-2.5 basis-0 ${isFree ? 'inset-ring inset-ring-record-loss' : 'bg-soft'}`}
            />
          ))}
          <span ref={markerRef} className="absolute inset-y-0 -ml-px w-0.5 bg-strong opacity-0" />
        </div>
        <div className="flex">
          {free.length === 0 && <span className="text-soft">stunned all the way</span>}
          {free.length > 0 &&
            placed.map(({ id, isFree, steps }) => (
              <span key={id} style={{ flexGrow: steps }} className="flex basis-0 justify-center">
                {isFree && <span className="whitespace-nowrap text-record-loss">{freeText(steps)}</span>}
              </span>
            ))}
        </div>
      </div>
      <MoveChip move={second} />
    </div>
  )
}
