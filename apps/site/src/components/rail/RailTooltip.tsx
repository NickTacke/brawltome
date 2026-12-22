import type { ReactNode } from 'react'
import type { PageStage } from '../page-stage'
import { StageTag } from '../page-stage'

// in a list that scrolls, an absolute tooltip would be clipped, so it is fixed at the height its link sets
const placements = {
  link: 'absolute left-full ml-4',
  scrolledLink: 'fixed top-(--tooltip-top) left-16 -translate-y-1/2',
}

// it fades in but leaves at once, so moving along the rail never shows two. invisible keeps a page search from finding it
const appearance =
  'invisible -translate-x-1 opacity-0 group-hover:visible group-hover:translate-x-0 group-hover:opacity-100 motion-safe:group-hover:transition-[opacity,translate] motion-safe:group-hover:duration-125 motion-safe:group-hover:ease-out group-focus-visible:visible group-focus-visible:translate-x-0 group-focus-visible:opacity-100'

// a badge sits as far from the right edge as from the top and bottom
const endPaddings = { label: 'pr-3', badge: 'pr-1.75' }

type RailTooltipProps = { children: ReactNode; stage?: PageStage; placement?: keyof typeof placements }

// the parent needs `group`, and names itself with aria-label
export function RailTooltip({ children, stage, placement = 'link' }: RailTooltipProps) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none z-40 flex h-9 items-center gap-2.5 rounded-control border border-line bg-raised pl-3 text-sm font-semibold whitespace-nowrap text-strong shadow-lg ${stage ? endPaddings.badge : endPaddings.label} ${placements[placement]} ${appearance}`}
    >
      <span>{children}</span>
      {stage ? <StageTag stage={stage} /> : null}
    </span>
  )
}
