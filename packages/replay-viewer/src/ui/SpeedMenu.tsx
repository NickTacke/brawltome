import type { Playback } from '../hooks/use-playback'
import { speedOptions } from '../hooks/use-playback'
import { BarMenu } from './BarMenu'
import { Choices } from './Choices'

type SpeedProps = { playback: Playback }

export function SpeedChoices({ playback, onChosen }: SpeedProps & { onChosen?: () => void }) {
  const options = speedOptions(playback.speed).map((speed) => ({ value: speed, label: `${speed}x` }))

  const choose = (speed: number) => {
    playback.setSpeed(speed)
    onChosen?.()
  }

  return <Choices label="Speed" options={options} chosen={playback.speed} onChoose={choose} />
}

export function SpeedMenu({ playback }: SpeedProps) {
  const speed = `${playback.speed}x`

  return (
    <BarMenu name="Speed" value={speed} face={speed} className="btv-speed">
      {(done) => <SpeedChoices playback={playback} onChosen={done} />}
    </BarMenu>
  )
}
