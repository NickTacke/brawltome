import { createHash } from 'node:crypto'

// the parts of a line the art export reads (scripts/export-*.ts in brawlhalla-anims), so two lines with the same
// digest draw the same art. arrays are taken whole and in order, as a manifest keeps indexes into them. when the export
// reads a new field, add it here and raise the art format
export const ART_INPUT_FIELDS = {
  line: ['patch'],
  match: ['map'],
  // each of match.players
  player: ['slot', 'name', 'legend', 'look'],
  timeline: ['playerLooks', 'startStep', 'endStep', 'animations', 'objectAnimations', 'objectLooks'],
  // each player's, from timeline.state by slot
  state: ['animation', 'weapon', 'look'],
  object: ['from', 'to', 'class', 'file', 'look', 'animation'],
  sidekick: ['file', 'look', 'animation', 'states'],
} as const

export type ArtInputPart = keyof typeof ART_INPUT_FIELDS

type Fields = Record<string, unknown>

// null for a line without a timeline, which has nothing to draw
export function digestArtInputs(line: unknown): string | null {
  const lineFields = fieldsOf(line)
  const timeline = lineFields.timeline

  if (!isFields(timeline)) {
    return null
  }

  const match = fieldsOf(lineFields.match)
  const players = listOf(match.players).map(fieldsOf)
  const states = fieldsOf(timeline.state)

  // the export reads no objects and no sidekicks the same as an empty list of them
  const inputs = {
    line: pick(lineFields, 'line'),
    match: pick(match, 'match'),
    players: players.map((player) => pick(player, 'player')),
    timeline: pick(timeline, 'timeline'),
    states: players.map((player) => pick(fieldsOf(states[String(player.slot)]), 'state')),
    objects: listOf(timeline.objects).map((object) => pick(fieldsOf(object), 'object')),
    sidekicks: listOf(timeline.sidekicks).map((sidekick) => pick(fieldsOf(sidekick), 'sidekick')),
  }

  return createHash('sha256').update(JSON.stringify(inputs)).digest('hex')
}

function pick(fields: Fields, part: ArtInputPart): unknown[] {
  const names: readonly string[] = ART_INPUT_FIELDS[part]

  return names.map((name) => fields[name])
}

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fieldsOf(value: unknown): Fields {
  return isFields(value) ? value : {}
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}
