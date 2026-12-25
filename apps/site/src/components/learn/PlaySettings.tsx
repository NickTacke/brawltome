import { LabelledChoices } from './LabelledChoices'
import type { PlayChoices } from './play-choices'
import { speedOptions, upOptions } from './play-choices'

type PlaySettingsProps = { choices: PlayChoices; onChange: (choices: PlayChoices) => void }

// how every combo and the training room play
export function PlaySettings({ choices, onChange }: PlaySettingsProps) {
  return (
    <div className="mt-3 border-t border-line/60 px-3 pt-3 pointer-coarse:hidden">
      <LabelledChoices
        label="Holding up and a side"
        labelWidth="w-46"
        value={choices.up}
        options={upOptions}
        onChange={(up) => onChange({ ...choices, up })}
      />
      <LabelledChoices
        label="Speed"
        labelWidth="w-46"
        value={choices.speed}
        options={speedOptions}
        onChange={(speed) => onChange({ ...choices, speed })}
      />
    </div>
  )
}
