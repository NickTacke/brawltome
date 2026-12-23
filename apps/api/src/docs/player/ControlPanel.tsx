import type { CameraMode, OverlayName } from '@brawltome/replay-viewer'
import { SPEEDS } from '@brawltome/replay-viewer'
import { useState } from 'react'
import type { Moment, Settings } from './settings'
import { moments, overlayChoices, overlayNotes } from './settings'

const cameraLabels: Record<CameraMode, string> = { game: "The game's own", stage: 'Whole stage' }
const cameras: readonly CameraMode[] = ['game', 'stage']

type Option = { label: string; isPressed?: boolean; onPick: () => void }

function Choice({ label, options }: { label: string; options: Option[] }) {
  return (
    <div className="player-choice" role="group" aria-label={label}>
      <span className="player-label">{label}</span>
      {options.map((option) => (
        <button key={option.label} type="button" aria-pressed={option.isPressed} onClick={option.onPick}>
          {option.label}
        </button>
      ))}
    </div>
  )
}

function OverlayToggles({ settings, onToggle }: { settings: Settings; onToggle: (name: OverlayName) => void }) {
  const [described, setDescribed] = useState<OverlayName>('hud')

  return (
    <div role="group" aria-label="Overlays">
      <span className="player-label">Overlays</span>
      <div className="player-overlays">
        {overlayChoices.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={settings.overlays[name]}
            onClick={() => onToggle(name)}
            onFocus={() => setDescribed(name)}
            onMouseEnter={() => setDescribed(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <p className="player-note">{overlayNotes[described]}</p>
    </div>
  )
}

type ControlPanelProps = {
  settings: Settings
  onChange: (change: Partial<Settings>) => void
  onWatch: (moment: Moment) => void
}

export function ControlPanel({ settings, onChange, onWatch }: ControlPanelProps) {
  const toggle = (name: OverlayName) =>
    onChange({ overlays: { ...settings.overlays, [name]: !settings.overlays[name] } })

  const cameraOptions = cameras.map((camera) => ({
    label: cameraLabels[camera],
    isPressed: camera === settings.camera,
    onPick: () => onChange({ camera }),
  }))

  const speedOptions = SPEEDS.map((speed) => ({
    label: `${speed}x`,
    isPressed: speed === settings.speed,
    onPick: () => onChange({ speed }),
  }))

  const momentOptions = moments.map((moment) => ({ label: moment.label, onPick: () => onWatch(moment) }))

  return (
    <div className="player-controls">
      <OverlayToggles settings={settings} onToggle={toggle} />
      <Choice label="Camera" options={cameraOptions} />
      <Choice label="Speed" options={speedOptions} />
      <Choice label="Watch" options={momentOptions} />
    </div>
  )
}
