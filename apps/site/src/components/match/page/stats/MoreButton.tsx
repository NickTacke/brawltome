type MoreButtonProps = { isWhole: boolean; label: string; onPress: () => void }

export function MoreButton({ isWhole, label, onPress }: MoreButtonProps) {
  return (
    <button
      type="button"
      aria-expanded={isWhole}
      onClick={onPress}
      className="-ml-3 flex h-9 cursor-pointer items-center rounded-md px-3 text-sm font-semibold text-soft transition-colors hover:bg-white/[0.06] hover:text-strong"
    >
      {isWhole ? 'Show less' : label}
    </button>
  )
}
