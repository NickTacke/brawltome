import type { Playback } from '../hooks/use-playback'
import { speedOptions } from '../hooks/use-playback'
import { BarMenu } from './BarMenu'
import { Choices } from './Choices'

type SpeedProps = { playback: Playback }

export function SpeedChoices({ playback }: SpeedProps) {
  const options = speedOptions(playback.speed).map((speed) => ({ value: speed, label: `${speed}x` }))

  return <Choices label="Speed" options={options} chosen={playback.speed} onChoose={playback.setSpeed} />
}

export function SpeedMenu({ playback }: SpeedProps) {
  const speed = `${playback.speed}x`

  return (
    <BarMenu name="Speed" value={speed} face={speed} className="btv-speed">
      <SpeedChoices playback={playback} />
    </BarMenu>
  )
}
