import type { SoundControl } from '../hooks/use-match-sound'
import { BarMenu } from './BarMenu'
import { SoundIcon } from './icons'
import { Toggle } from './Toggle'

// the game's sound, its music and how loud they are, behind one button
export function SoundMenu({ sound }: { sound: SoundControl }) {
  const { settings, onChange } = sound

  return (
    <BarMenu
      name="Sound"
      value={settings.isOn ? 'on' : 'off'}
      face={<SoundIcon isOn={settings.isOn} />}
      className="btv-sound"
    >
      <Toggle label="Sound" isOn={settings.isOn} onChange={(isOn) => onChange({ ...settings, isOn })} />
      <Toggle label="Music" isOn={settings.hasMusic} onChange={(hasMusic) => onChange({ ...settings, hasMusic })} />
      <label className="btv-menu-row">
        <span>Volume</span>
        <input
          type="range"
          className="btv-volume"
          min={0}
          max={100}
          value={Math.round(settings.volume * 100)}
          onChange={(event) => onChange({ ...settings, volume: Number(event.currentTarget.value) / 100 })}
        />
      </label>
    </BarMenu>
  )
}
