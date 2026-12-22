import { HoverReveal } from '../../player/HoverReveal'

// the star of the game's own Valhallan banner
export function ValhallanStar() {
  return (
    <span className="flex shrink-0 2xl:ml-0.5">
      <HoverReveal
        label="Valhallan"
        trigger={<img src="/images/valhallan-star.svg" alt="" width={20} height={20} className="size-4 2xl:size-5" />}
      >
        <span className="block px-2 py-1 text-sm font-medium whitespace-nowrap text-text">Valhallan</span>
      </HoverReveal>
    </span>
  )
}
