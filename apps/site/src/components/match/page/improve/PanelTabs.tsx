type Tab = 'openings' | 'review'

const tabs: Array<{ id: Tab; name: string }> = [
  { id: 'review', name: 'Review' },
  { id: 'openings', name: 'Openings' },
]

export function PanelTabs({ tab, onPick }: { tab: Tab; onPick: (tab: Tab) => void }) {
  return (
    <div className="flex h-12 flex-none items-stretch gap-6 border-b border-line/50 px-4">
      {tabs.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === tab}
          onClick={() => onPick(id)}
          className={`-mb-px cursor-pointer border-b-2 text-[0.9375rem] font-bold transition-colors ${id === tab ? 'border-strong text-strong' : 'border-transparent text-soft hover:text-strong'}`}
        >
          {name}
        </button>
      ))}
    </div>
  )
}
