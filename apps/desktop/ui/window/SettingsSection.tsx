import type { ReactNode } from 'react'
import type { OverlayPosition, Settings } from './app-status'
import { PositionPicker } from './PositionPicker'

export type SettingsActions = {
  onOverlayPositionChange: (position: OverlayPosition) => void
  onStartsWithWindowsChange: (isOn: boolean) => void
  onUploadsMatchesChange: (isOn: boolean) => void
  onUploadsCustomRoomsChange: (isOn: boolean) => void
}

type SettingsSectionProps = SettingsActions & {
  settings: Settings
  // rows above the settings
  children?: ReactNode
}

export function SettingsSection({
  settings,
  children,
  onOverlayPositionChange,
  onStartsWithWindowsChange,
  onUploadsMatchesChange,
  onUploadsCustomRoomsChange,
}: SettingsSectionProps) {
  return (
    <section className="settings">
      {children}
      <ToggleRow label="Upload my matches" isOn={settings.uploadsMatches} onChange={onUploadsMatchesChange} />
      <ToggleRow
        label="Custom rooms too"
        isOn={settings.uploadsMatches && settings.uploadsCustomRooms}
        isDisabled={!settings.uploadsMatches}
        onChange={onUploadsCustomRoomsChange}
      />
      <ToggleRow label="Start with Windows" isOn={settings.startsWithWindows} onChange={onStartsWithWindowsChange} />
      <div className="setting-row">
        <span className="setting">Overlay spot</span>
        <PositionPicker position={settings.overlayPosition} onChange={onOverlayPositionChange} />
      </div>
    </section>
  )
}

type ToggleRowProps = { label: string; isOn: boolean; isDisabled?: boolean; onChange: (isOn: boolean) => void }

export function ToggleRow({ label, isOn, isDisabled = false, onChange }: ToggleRowProps) {
  return (
    <div className={isDisabled ? 'setting-row is-disabled' : 'setting-row'}>
      <span className="setting">{label}</span>
      <button
        type="button"
        role="switch"
        className="toggle"
        aria-label={label}
        aria-checked={isOn}
        disabled={isDisabled}
        onClick={() => onChange(!isOn)}
      >
        <span className="toggle-knob" />
      </button>
    </div>
  )
}
