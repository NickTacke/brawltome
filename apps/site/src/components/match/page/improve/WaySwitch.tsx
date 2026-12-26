import type { ControlsPlace, Way } from './ways'
import { ways } from './ways'

const names: Record<Way, string> = {
  now: 'Now',
  '1': '1 Review',
  '2': '2 Stocks',
  '3': '3 Moves',
  '4': '4 Review and stocks',
}

// only for comparing the directions
type WaySwitchProps = {
  way: Way
  onPick: (way: Way) => void
  place: ControlsPlace
  onPlace: (place: ControlsPlace) => void
}

const places: Array<{ id: ControlsPlace; name: string }> = [
  { id: 'above', name: 'A Bar above' },
  { id: 'picture', name: 'B On the picture' },
]

export function WaySwitch({ way, onPick, place, onPlace }: WaySwitchProps) {
  return (
    <div className="fixed right-4 bottom-4 z-50 max-lg:right-2 max-lg:bottom-[4.5rem] flex gap-1 rounded-lg border border-line bg-raised p-1 text-sm font-semibold shadow-xl">
      {places.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          onClick={() => onPlace(id)}
          className={`h-8 cursor-pointer rounded-md px-3 max-lg:hidden ${id === place ? 'bg-strong text-ink' : 'text-soft hover:text-strong'}`}
        >
          {name}
        </button>
      ))}
      <span className="mx-1 w-px bg-line max-lg:hidden" />
      {ways.map((entry) => (
        <button
          key={entry}
          type="button"
          onClick={() => onPick(entry)}
          className={`h-8 cursor-pointer rounded-md px-3 ${entry === way ? 'bg-strong text-ink' : 'text-soft hover:text-strong'}`}
        >
          <span className="max-lg:hidden">{names[entry]}</span>
          <span className="lg:hidden">{entry === 'now' ? 'Now' : entry}</span>
        </button>
      ))}
    </div>
  )
}
