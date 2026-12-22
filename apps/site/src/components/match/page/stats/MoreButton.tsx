type MoreButtonProps = {
  isWhole: boolean
  label: string
  onPress: () => void
  // under a list, or at the end of a section's title
  place?: 'under' | 'title'
}

// its words line up with what is over it, not its edges
const places = { under: 'mt-2 -mb-3 -ml-3', title: '-mr-3' }

// shows the rest of a list and folds it away again
export function MoreButton({ isWhole, label, onPress, place = 'under' }: MoreButtonProps) {
  return (
    <button
      type="button"
      aria-expanded={isWhole}
      onClick={onPress}
      className={`flex h-9 shrink-0 cursor-pointer items-center rounded-md px-3 text-sm font-semibold text-soft transition-colors hover:bg-white/[0.06] hover:text-strong max-lg:h-11 ${places[place]}`}
    >
      {isWhole ? 'Show less' : label}
    </button>
  )
}
