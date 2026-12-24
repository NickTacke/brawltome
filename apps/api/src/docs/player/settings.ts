import type { CameraMode, OverlayName, Overlays, PlayToOptions } from '@brawltome/replay-viewer'
import { DEFAULT_OVERLAYS, OVERLAY_NAMES } from '@brawltome/replay-viewer'

// what the reader has set next to the player
export type Settings = { overlays: Overlays; camera: CameraMode; speed: number; moment: Moment | undefined }

export type Moment = { label: string; step: number; options: PlayToOptions }

export const defaultSettings: Settings = { overlays: DEFAULT_OVERLAYS, camera: 'game', speed: 1, moment: undefined }

// the still behind the player shows this step, so nothing moves when the match takes its place
export const firstStep = 1910

// steps of the example match, the viewer demo's 1v1. the KO is a step later, when the player is gone
export const moments: readonly Moment[] = [
  { label: 'A hit', step: 1912, options: { from: 1800, slowMs: 400 } },
  { label: 'A KO', step: 3591, options: { from: 3420, slowMs: 400 } },
  { label: 'Last stock', step: 10150, options: { from: 10000, slowMs: 400 } },
]

// the example match was read before a replay had its screen shakes and sidekicks, so there is nothing to switch
const notInExample = new Set<OverlayName>(['shake', 'sidekicks'])

export const overlayChoices = OVERLAY_NAMES.filter((name) => !notInExample.has(name))

export const overlayNotes: Record<OverlayName, string> = {
  hud: "Each player's damage and stocks, in the corner.",
  names: 'The first three letters of each name. Click the match and hold Tab for the whole name.',
  knockouts: 'Who knocked out whom, right after it.',
  shake: 'The screen shakes on a hard hit or a KO.',
  sidekicks: 'Who carries a player back in after a KO.',
  inputs: 'The buttons each player holds, and their move.',
  trail: 'The last second of each path.',
  path: 'Where each player went this stock.',
  hitboxes: "Each attack's hit shapes, in the attacker's colour.",
  hurtboxes: 'The capsule a hit is tested against.',
  launches: 'Where a hit sends the player, longer when stronger.',
  stun: 'How much stun is left.',
  stage: 'Collision lines and blast zones.',
}
