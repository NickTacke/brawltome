import { skeletonAvatarStyle, skeletonBarStyle } from '../../table-styles'
import { columnsStyle, rowHeightStyle } from '../board-columns'

const nameWidths = ['w-24', 'w-36', 'w-20', 'w-32', 'w-28']
const avatarSlots = ['first', 'second']

type BoardRowSkeletonProps = { index: number; avatarCount: number; gridStyle?: string }

export function BoardRowSkeleton({ index, avatarCount, gridStyle = columnsStyle }: BoardRowSkeletonProps) {
  return (
    <tr className={`rounded-md even:bg-black/[0.08] ${rowHeightStyle(avatarCount)} ${gridStyle}`}>
      <td>
        <span className={`${skeletonBarStyle} w-5`} />
      </td>
      <td className="flex min-w-0 items-center gap-3">
        <span className="flex shrink-0 gap-1">
          {avatarSlots.slice(0, avatarCount).map((slot) => (
            <span key={slot} className={skeletonAvatarStyle} />
          ))}
        </span>
        <span className={`${skeletonBarStyle} ${nameWidths[index % nameWidths.length]}`} />
      </td>
      <td>
        <span className={`${skeletonBarStyle} ml-auto w-11`} />
      </td>
    </tr>
  )
}
