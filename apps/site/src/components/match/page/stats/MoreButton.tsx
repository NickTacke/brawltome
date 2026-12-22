type MoreButtonProps = {
  isWhole: boolean
  label: string
  onPress: () => void
}

// shows the rest of a section from the end of its title, and folds it away again. its words line up with the section's
// side, not its edges
export function MoreButton({ isWhole, label, onPress }: MoreButtonProps) {
  return (
    <button
      type="button"
      aria-expanded={isWhole}
      onClick={onPress}
      className="-mr-3 flex h-9 shrink-0 cursor-pointer items-center rounded-md px-3 text-sm font-semibold text-soft transition-colors hover:bg-white/[0.06] hover:text-strong max-lg:h-11"
    >
      {isWhole ? 'Show less' : label}
    </button>
  )
}
