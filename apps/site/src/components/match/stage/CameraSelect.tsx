import { FilterSelect } from '../../FilterSelect'
import type { CameraMode } from './camera-mode'
import { cameraModeOptions, isCameraMode } from './camera-mode'

export function CameraSelect({ mode, onMode }: { mode: CameraMode; onMode: (mode: CameraMode) => void }) {
  return (
    <FilterSelect
      label="Camera"
      value={mode}
      options={cameraModeOptions}
      onChange={(value) => isCameraMode(value) && onMode(value)}
    />
  )
}
