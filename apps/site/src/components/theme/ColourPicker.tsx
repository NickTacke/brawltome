import { useState } from 'react'
import { ColourArea } from './ColourArea'
import type { ColourRange } from './colour-ranges'
import { clampToRange } from './colour-ranges'
import type { Oklch } from './colour-space'
import { hexToOklch, oklchToHex, parseHex } from './colour-space'

const hueStops = Array.from({ length: 13 }, (_, index) =>
  oklchToHex({ lightness: 0.75, chroma: 0.13, hue: index * 30 }),
)

const hueTrack = `linear-gradient(to right, ${hueStops.join(', ')})`

const hueThumbStyle =
  '[&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-transparent [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_rgb(0_0_0/0.5)] [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-transparent'

type HexFieldProps = { label: string; value: string; onType: (hex: string) => void }

// takes a typed or pasted colour as soon as it is one. what was typed stays until the field is left
function HexField({ label, value, onType }: HexFieldProps) {
  const [typed, setTyped] = useState<string | null>(null)

  function type(text: string) {
    const hex = parseHex(text)

    setTyped(text)

    if (hex) {
      onType(hex)
    }
  }

  return (
    <input
      value={typed ?? value}
      aria-label={`${label} hex`}
      maxLength={7}
      spellCheck={false}
      autoComplete="off"
      onFocus={(event) => event.target.select()}
      onChange={(event) => type(event.target.value)}
      onBlur={() => setTyped(null)}
      // enter belongs to the colour here, not to saving the theme around it
      onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
      className="w-20 border-b border-transparent bg-transparent py-0.5 text-right font-mono text-sm text-strong outline-none transition-colors hover:border-line focus:border-primary"
    />
  )
}

type ColourPickerProps = { label: string; value: string; range: ColourRange; onChange: (hex: string) => void }

// one of a theme's colours, picked on the page: an area for its shade, a strip for its hue and a field for a hex
export function ColourPicker({ label, value, range, onChange }: ColourPickerProps) {
  // kept beside the hex, which forgets the hue of a grey and the chroma a screen can't show
  const [colour, setColour] = useState(() => clampToRange(hexToOklch(value), range))

  function change(next: Oklch) {
    const inRange = clampToRange(next, range)

    setColour(inRange)
    onChange(oklchToHex(inRange))
  }

  return (
    <div>
      <div className="flex h-9 items-center justify-between gap-3">
        <span className="text-sm font-semibold text-strong">{label}</span>
        <HexField label={label} value={oklchToHex(colour)} onType={(hex) => change(hexToOklch(hex))} />
      </div>
      <ColourArea label={label} colour={colour} range={range} onChange={change} />
      <input
        type="range"
        min={0}
        max={360}
        value={Math.round(colour.hue)}
        aria-label={`${label} hue`}
        onChange={(event) => change({ ...colour, hue: Number(event.target.value) })}
        className={`mt-3 block h-3 w-full cursor-pointer appearance-none rounded-full outline-offset-2 ${hueThumbStyle}`}
        style={{ background: hueTrack }}
      />
    </div>
  )
}
