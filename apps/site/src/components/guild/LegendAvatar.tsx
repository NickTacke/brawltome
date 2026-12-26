import { legendAvatarUrl } from './legend-avatar-url'

type LegendAvatarProps = { legend: string | null; skinId?: number | null }

export function LegendAvatar({ legend, skinId }: LegendAvatarProps) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-raised sm:size-7">
      <img src={legendAvatarUrl(legend, skinId)} alt="" loading="lazy" className="size-full object-cover object-top" />
    </span>
  )
}
