import { AltArrowDown } from '@solar-icons/react'

type WayBackButtonProps = { title: string; onPress: () => void }

// beside the match's facts on a wide screen, over the page's end on a phone, where the replay is above it
export function WayBackButton({ title, onPress }: WayBackButtonProps) {
  return (
    <button
      type="button"
      onClick={onPress}
      className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-raised pr-3.5 pl-2.5 text-sm font-semibold text-strong transition-[filter] duration-150 hover:brightness-125 active:brightness-110 max-lg:fixed max-lg:bottom-4 max-lg:left-1/2 max-lg:z-30 max-lg:h-11 max-lg:-translate-x-1/2 max-lg:pr-5 max-lg:pl-4 max-lg:shadow-xl"
    >
      <AltArrowDown className="size-5" aria-hidden />
      Back to {title}
    </button>
  )
}
