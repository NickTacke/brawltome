import type { StringSoFar } from '@brawltome/game-player'
import { LabelledChoices } from './LabelledChoices'
import type { RoomChoices } from './play-choices'
import { damageOptions, opponentOptions } from './play-choices'
import { StringLine } from './StringLine'

type TrainingRoomProps = {
  string: StringSoFar | null
  choices: RoomChoices
  onChange: (choices: RoomChoices) => void
}

// what goes under the picture when it shows no combo
export function TrainingRoom({ string, choices, onChange }: TrainingRoomProps) {
  return (
    <div className="pointer-coarse:hidden">
      <StringLine string={string} />
      <div className="mt-1 flex flex-wrap items-center gap-x-11">
        <LabelledChoices
          label="Opponent"
          value={choices.opponent}
          options={opponentOptions}
          onChange={(opponent) => onChange({ ...choices, opponent })}
        />
        <LabelledChoices
          label="Damage"
          value={choices.damage}
          options={damageOptions}
          onChange={(damage) => onChange({ ...choices, damage })}
        />
      </div>
    </div>
  )
}
