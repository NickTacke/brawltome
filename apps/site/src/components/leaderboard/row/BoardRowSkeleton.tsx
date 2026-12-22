import { skeletonAvatarStyle, skeletonBarStyle } from '../../table-styles'
import { columnsStyle } from '../board-columns'

const nameWidths = ['w-24', 'w-36', 'w-20', 'w-32', 'w-28']
const avatarSlots = ['first', 'second']

type BoardRowSkeletonProps = { index: number; avatarCount: number }

export function BoardRowSkeleton({ index, avatarCount }: BoardRowSkeletonProps) {
  const heightStyle = avatarCount > 1 ? 'h-20 md:h-14 lg:h-12' : 'h-14 md:h-12'

  return (
    <tr className={`rounded-md even:bg-black/[0.08] ${heightStyle} ${columnsStyle}`}>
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
