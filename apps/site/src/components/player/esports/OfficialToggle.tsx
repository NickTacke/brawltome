type OfficialToggleProps = { isOn: boolean; onChange: (isOn: boolean) => void }

export function OfficialToggle({ isOn, onChange }: OfficialToggleProps) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      title="Only events run by Brawlhalla"
      onClick={() => onChange(!isOn)}
      className={`h-9 rounded-control border border-line px-3 text-sm font-semibold transition-colors max-sm:px-2.5 ${isOn ? 'bg-raised text-strong' : 'text-soft hover:text-strong'}`}
    >
      Official
    </button>
  )
}
