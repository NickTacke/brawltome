// what the viewer can draw over the match. stun reads the launches' stun, and the hitstun for timelines without
// launches
export type OverlayName =
  | 'hud'
  | 'names'
  | 'knockouts'
  | 'shake'
  | 'sidekicks'
  | 'inputs'
  | 'trail'
  | 'path'
  | 'hitboxes'
  | 'stage'
  | 'hurtboxes'
  | 'launches'
  | 'stun'

export type Overlays = Record<OverlayName, boolean>

export const OVERLAY_NAMES: readonly OverlayName[] = [
  'hud',
  'names',
  'knockouts',
  'shake',
  'sidekicks',
  'inputs',
  'trail',
  'path',
  'hitboxes',
  'stage',
  'hurtboxes',
  'launches',
  'stun',
]

export const DEFAULT_OVERLAYS: Overlays = {
  hud: true,
  names: false,
  knockouts: false,
  shake: false,
  sidekicks: false,
  inputs: false,
  trail: false,
  path: false,
  hitboxes: false,
  stage: false,
  hurtboxes: false,
  launches: false,
  stun: false,
}

export const OVERLAY_LABELS: Record<OverlayName, string> = {
  hud: 'Damage and stocks',
  names: 'Names over players',
  knockouts: 'KOs',
  shake: 'Screen shake',
  sidekicks: 'Sidekicks',
  inputs: 'Inputs',
  trail: 'Trail',
  path: 'Stock path',
  hitboxes: 'Hitboxes',
  stage: 'Collision and blast zones',
  hurtboxes: 'Hurtboxes',
  launches: 'Launch and DI',
  stun: 'Stun',
}

export function overlaysWith(overrides: Partial<Overlays> | undefined): Overlays {
  return { ...DEFAULT_OVERLAYS, ...overrides }
}
