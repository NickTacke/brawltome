import type { ComponentProps } from 'react'
import { Choices } from '../stats/StatsSection'

type LabelledChoicesProps<Value extends string> = ComponentProps<typeof Choices<Value>> & { labelWidth?: string }

export function LabelledChoices<Value extends string>({ labelWidth = '', ...choices }: LabelledChoicesProps<Value>) {
  return (
    <div className="flex items-center gap-5">
      <span aria-hidden="true" className={`text-sm whitespace-nowrap text-soft ${labelWidth}`}>
        {choices.label}:
      </span>
      <Choices {...choices} />
    </div>
  )
}
