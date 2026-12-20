import type { MomentClass } from '@brawltome/contracts'
import { classLabels, classRules } from './moment-class'

export function MomentClassTag({ kind }: { kind: MomentClass }) {
  return (
    <span title={classRules[kind]} className="shrink-0 text-sm font-bold text-strong">
      {classLabels[kind]}
    </span>
  )
}
