import type { CSSProperties } from 'react'
import { atPercent, muteToggled, percentOf } from '../hooks/sound-settings'
import type { SoundControl } from '../hooks/use-match-sound'
import { BarMenu } from './BarMenu'
import { SoundIcon } from './icons'
import { Toggle } from './Toggle'

type VolumeStyle = CSSProperties & { '--btv-volume': string }

// the sound's volume, its mute and its music
export function SoundChoices({ settings, onChange }: SoundControl) {
  const { isOn } = settings
  const percent = percentOf(settings)
  const style: VolumeStyle = { '--btv-volume': `${percent}%` }

  return (
    <>
      <div className="btv-volume-row">
        <button
          type="button"
          className="btv-button btv-icon-button"
          aria-label={isOn ? 'Mute' : 'Unmute'}
          onClick={() => onChange(muteToggled(settings))}
        >
          <SoundIcon isOn={isOn} />
        </button>
        <input
          type="range"
          className="btv-volume"
          style={style}
          aria-label="Volume"
          min={0}
          max={100}
          value={percent}
          onChange={(event) => onChange(atPercent(settings, Number(event.currentTarget.value)))}
        />
      </div>
      <Toggle label="Music" isOn={settings.hasMusic} onChange={(hasMusic) => onChange({ ...settings, hasMusic })} />
    </>
  )
}

// how loud the game's sound is and whether its music plays, behind one button
export function SoundMenu({ sound }: { sound: SoundControl }) {
  const { isOn } = sound.settings

  return (
    <BarMenu name="Sound" value={isOn ? 'on' : 'off'} face={<SoundIcon isOn={isOn} />} className="btv-sound">
      <SoundChoices {...sound} />
    </BarMenu>
  )
}
