import type { Opponent, StringSoFar } from '@brawltome/game-player'
import { OPPONENTS } from '@brawltome/game-player'
import { useState } from 'react'
import { Choices, StatsSection } from '../stats/StatsSection'
import { ComboPlayer } from './ComboPlayer'
import { StringLine } from './StringLine'

type TrainingRoomProps = { gameUrl: string; weapons: string[]; isNeutralFirst: boolean }

const opponentLabels: Record<Opponent, string> = {
  stands: 'Stands',
  'dodges out': 'Dodges out',
  'jumps out': 'Jumps out',
  'walks about': 'Walks',
}

const opponentOptions = OPPONENTS.map((opponent) => ({ value: opponent, label: opponentLabels[opponent] }))
const damageOptions = ['0', '50', '100', '150'].map((damage) => ({ value: damage, label: `${damage}%` }))

// what the picture shows them with until the game starts
const shownWeapon = 'Sword'

export function TrainingRoom({ gameUrl, weapons, isNeutralFirst }: TrainingRoomProps) {
  const [weapon, setWeapon] = useState(weapons.includes(shownWeapon) ? shownWeapon : weapons[0])
  const [opponent, setOpponent] = useState<Opponent>('stands')
  const [damage, setDamage] = useState('0')
  const [string, setString] = useState<StringSoFar | null>(null)

  return (
    <StatsSection id="training" title="Training">
      <ComboPlayer
        gameUrl={gameUrl}
        weapon={weapon}
        opponent={opponent}
        damage={Number(damage)}
        isNeutralFirst={isNeutralFirst}
        onString={setString}
      >
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 pointer-coarse:hidden">
          <StringLine string={string} />
          <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
            <Choices
              label="Weapon"
              value={weapon}
              options={weapons.map((name) => ({ value: name, label: name }))}
              onChange={setWeapon}
            />
            <Choices label="Opponent" value={opponent} options={opponentOptions} onChange={setOpponent} />
            <Choices label="Damage" value={damage} options={damageOptions} onChange={setDamage} />
          </div>
        </div>
      </ComboPlayer>
    </StatsSection>
  )
}
