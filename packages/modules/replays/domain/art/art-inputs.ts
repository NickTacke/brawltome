import { createHash } from 'node:crypto'

// the parts of a line the art export reads (scripts/export-*.ts in brawlhalla-anims), so two lines with the same
// digest draw the same art. arrays are taken whole and in order, as a manifest keeps indexes into them. when the export
// reads a new field, add it here and raise the art format

type Fields = Record<string, unknown>

const playerFields = ['slot', 'name', 'legend', 'look']
const stateFields = ['animation', 'weapon', 'look']
const objectFields = ['from', 'to', 'class', 'file', 'look', 'animation']
const sidekickFields = ['file', 'look', 'animation', 'states']

// null for a line without a timeline, which has nothing to draw
export function digestArtInputs(line: unknown): string | null {
  const { patch, match, timeline } = fieldsOf(line)

  if (!isFields(timeline)) {
    return null
  }

  const { map, players } = fieldsOf(match)
  const linePlayers = listOf(players).map(fieldsOf)
  const states = fieldsOf(timeline.state)

  // the export reads no objects and no sidekicks the same as an empty list of them
  const inputs = {
    patch,
    map,
    players: linePlayers.map((player) => pick(player, playerFields)),
    playerLooks: timeline.playerLooks,
    startStep: timeline.startStep,
    endStep: timeline.endStep,
    animations: timeline.animations,
    states: linePlayers.map((player) => pick(fieldsOf(states[String(player.slot)]), stateFields)),
    objectAnimations: timeline.objectAnimations,
    objectLooks: timeline.objectLooks,
    objects: listOf(timeline.objects).map((object) => pick(fieldsOf(object), objectFields)),
    sidekicks: listOf(timeline.sidekicks).map((sidekick) => pick(fieldsOf(sidekick), sidekickFields)),
  }

  return createHash('sha256').update(JSON.stringify(inputs)).digest('hex')
}

function pick(fields: Fields, names: string[]): unknown[] {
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
