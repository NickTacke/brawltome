import type { ControlsPlace } from './ways'

const places: Array<{ id: ControlsPlace; name: string }> = [
  { id: 'call', name: 'Call' },
  { id: 'edges', name: 'B1 Edges' },
  { id: 'dock', name: 'B2 Bar' },
]

type WaySwitchProps = { place: ControlsPlace; onPlace: (place: ControlsPlace) => void }

// only for comparing the new controls with the two that were turned down. a narrow page has one set
export function WaySwitch({ place, onPlace }: WaySwitchProps) {
  return (
    <div className="fixed right-4 bottom-4 z-50 flex gap-1 rounded-lg border border-line bg-raised p-1 text-sm font-semibold shadow-xl max-lg:hidden">
      {places.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          onClick={() => onPlace(id)}
          className={`h-8 cursor-pointer rounded-md px-3 ${id === place ? 'bg-strong text-ink' : 'text-soft hover:text-strong'}`}
        >
          {name}
        </button>
      ))}
    </div>
  )
}
