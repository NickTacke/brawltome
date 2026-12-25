// up, a side and light together is one of these
export const upOptions = [
  { value: 'neutral', label: 'Neutral' },
  { value: 'side', label: 'Side' },
] as const

export const speedOptions = [
  { value: '0.5', label: '0.5x' },
  { value: '0.75', label: '0.75x' },
  { value: '1', label: '1x' },
] as const

export type UpChoice = (typeof upOptions)[number]['value']
export type SpeedChoice = (typeof speedOptions)[number]['value']
