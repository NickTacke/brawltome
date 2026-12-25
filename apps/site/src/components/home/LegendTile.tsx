import { legendAvatarUrl } from '../guild/legend-avatar-url'

type LegendTileProps = {
  legendNameKey: string
  name: string
  // the whole name at least, which the narrow columns cut off
  title: string
  // from 0 to 1
  share: number
  shareStyle: string
}

// one tile for both halves of the row, so they line up
export function LegendTile({ legendNameKey, name, title, share, shareStyle }: LegendTileProps) {
  return (
    <figure title={title} className="flex min-w-0 flex-col items-center">
      <div className="size-12 overflow-hidden rounded-lg bg-raised">
        <img src={legendAvatarUrl(legendNameKey)} alt="" loading="lazy" className="size-full object-cover object-top" />
      </div>
      <figcaption className="mt-1.5 max-w-full truncate text-center text-xs font-semibold text-text">{name}</figcaption>
      <span className={`numeric text-xs ${shareStyle}`}>{(share * 100).toFixed(1)}%</span>
    </figure>
  )
}
