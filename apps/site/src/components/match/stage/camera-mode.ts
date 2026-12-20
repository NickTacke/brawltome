export type CameraMode = 'game' | 'stage'

export const cameraModeOptions: Array<{ value: CameraMode; label: string }> = [
  { value: 'game', label: 'Game' },
  { value: 'stage', label: 'Fixed' },
]

// checked frame by frame against the view the game draws
export const defaultCameraMode: CameraMode = 'game'

export function isCameraMode(value: string): value is CameraMode {
  return cameraModeOptions.some((option) => option.value === value)
}
