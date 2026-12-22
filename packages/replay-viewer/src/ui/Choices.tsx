type Option<Value> = { value: Value; label: string }

type ChoicesProps<Value> = {
  label: string
  options: Array<Option<Value>>
  chosen: Value
  onChoose: (value: Value) => void
}

// one of a few, all in sight
export function Choices<Value extends string | number>({ label, options, chosen, onChoose }: ChoicesProps<Value>) {
  return (
    <div className="btv-choices" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="btv-choice"
          aria-pressed={option.value === chosen}
          onClick={() => onChoose(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
