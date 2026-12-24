// soon: the page isn't there yet. wip: it works, but isn't finished
export type PageStage = 'soon' | 'wip'

export const stageLabels = { soon: 'Soon', wip: 'WIP' } as const satisfies Record<PageStage, string>

// the outline of the game's own hammer, from images/weapons/Hammer.svg
const hammerOutline =
  'M195 -184L192 -190L190 -194L189 -194L181 -198L181 -196L169 -200L106 -216Q90 -224 64 -251L5 -310L-12 -327Q-34 -359 -57 -351L-113 -296L-189 -220Q-196 -199 -164 -176L-146 -158L-121 -133L-115 -127L-109 -121L-108 -119L-108 -115L-102 -100L-102 -98L-96 -81L-99 -67L-99 -63L-100 -58L-103 -51L-107 -46L-108 -46L-111 -43L-113 -39L-147 -4L-149 0L-151 2L-152 13L-152 17L-152 19L-161 36L-165 40L-167 43L-173 48L-188 73Q-197 99 -182 117L-180 119L-182 120L-183 121L-185 123L-280 218L-332 270L-338 276L-277 337L-271 331L-219 279L-125 183L-123 181L-122 180L-121 181L-119 179L-119 180Q-101 195 -75 186L-50 171L-45 165L-36 158L-21 150L-21 149L-15 150L-4 149L-2 147L2 145L37 110L38 109L44 103L47 100L54 97L71 91L94 99L96 99L103 102L112 104L119 107L155 143L173 161Q197 194 218 185L220 185L222 183L267 138L273 132L300 104L345 60L347 57Q358 32 325 9L306 -9L248 -67Q215 -99 210 -115L210 -120L209 -120L207 -127L201 -150L198 -165L193 -185L195 -184Z'

function Hammer({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="-338 -360 698 698" className={className}>
      <path d={hammerOutline} />
    </svg>
  )
}

const besideTitle = {
  badge: 'h-7 gap-1 pr-2 pl-1.5 text-sm sm:h-10 sm:gap-1.5 sm:pr-3 sm:pl-2.5 sm:text-xl',
  hammer: 'size-4 sm:size-6',
}

const besideButton = {
  badge:
    'h-9 gap-1.5 pr-3 pl-2.5 text-[0.9375rem] max-lg:h-6 max-lg:gap-1 max-lg:rounded-md max-lg:pr-2 max-lg:pl-1.5 max-lg:text-[0.8125rem]',
  hammer: 'size-5 max-lg:size-3.5',
}

// a white badge for an unfinished page, beside its title or as tall as the button it stands next to. on a narrow page that
// one is small, as it stands beside the title too
export function WipBadge({ isBesideButton = false }: { isBesideButton?: boolean }) {
  const look = isBesideButton ? besideButton : besideTitle

  return (
    <span
      title="Work in progress"
      className={`flex shrink-0 items-center rounded-control bg-strong text-ink ${look.badge}`}
    >
      <Hammer className={`fill-current ${look.hammer}`} />
      <span className="leading-none font-bold">{stageLabels.wip}</span>
    </span>
  )
}

// wip is the white badge. soon is the same badge drawn as an outline only, as nothing is built yet
const tagStyles = {
  soon: {
    badge: 'text-strong inset-ring inset-ring-strong/45',
    // the outline touches the edges of its box, so the line may run just over them
    hammer: 'overflow-visible fill-none stroke-current stroke-52 [stroke-linejoin:round]',
  },
  wip: { badge: 'bg-strong text-ink', hammer: 'fill-current' },
} as const satisfies Record<PageStage, { badge: string; hammer: string }>

const tagSizes = {
  label: { badge: 'h-5 gap-1 rounded pr-1.5 pl-1.25 text-[0.6875rem]', hammer: 'size-3' },
  row: { badge: 'h-6 gap-1 rounded-md pr-2 pl-1.5 text-[0.8125rem]', hammer: 'size-3.5' },
} as const

type StageTagProps = { stage: PageStage; size?: keyof typeof tagSizes }

// the same badge at the size of a tooltip label, or of a row in the phone menu
export function StageTag({ stage, size = 'label' }: StageTagProps) {
  const style = tagStyles[stage]
  const dimensions = tagSizes[size]

  return (
    <span className={`flex shrink-0 items-center leading-none font-bold ${dimensions.badge} ${style.badge}`}>
      <Hammer className={`${dimensions.hammer} ${style.hammer}`} />
      {stageLabels[stage]}
    </span>
  )
}
