import { parseArtPath } from './art-paths'

// a patch's set index (sets/<sha256>.json) comes from the replay worker's predraw job and names every pre-drawn set of
// the patch: by skin id, by weapon skin id, and by player class and animation, the merged class groups a match's
// manifest names in place of their class sets, and the effects drawn ahead (SetIndex in the brawlhalla-anims export's
// src/format.ts). it is kept as the patch's index only when every file it names is in the art bucket

// the index's words for a row that needs no set of its own
const NOT_A_SET = new Set(['nothing to draw', 'draw per look'])

// sets holds every file the index names: sets, merged groups and effects
export type SetIndex = { patch: string; format: number; sets: string[] }

export function readSetIndex(index: unknown): SetIndex | { reason: string } {
  if (!isRecord(index)) {
    return { reason: 'the set index is not a json object' }
  }

  if (typeof index.patch !== 'string') {
    return { reason: 'the set index names no patch' }
  }

  if (!isFormat(index.format)) {
    return { reason: 'the set index names no set format' }
  }

  const { skins, weaponSkins, classes } = index

  if (!isRecord(skins) || !isRecord(weaponSkins) || !isRecord(classes)) {
    return { reason: 'the set index lacks its skins, weapon skins or classes' }
  }

  const classNames = classSetNames(classes)

  if (!classNames) {
    return { reason: "the set index's classes are not sets by class and animation" }
  }

  const names = [...Object.values(skins), ...Object.values(weaponSkins), ...classNames]
  const wrong = names.find((name) => !isSetName(name))

  if (wrong !== undefined) {
    return { reason: `the set index names ${String(wrong).slice(0, 100)}, not a set` }
  }

  const setNames = names.filter((name) => typeof name === 'string')
  const classSets = classNames.filter((name) => typeof name === 'string' && !NOT_A_SET.has(name))
  const merges = mergedGroups(index.merges, new Set(classSets))

  if ('reason' in merges) {
    return merges
  }

  const effects = effectPaths(index.effects)

  if ('reason' in effects) {
    return effects
  }

  const sets = [...setNames.filter((name) => !NOT_A_SET.has(name)), ...merges.paths, ...effects.paths]

  return { patch: index.patch, format: index.format, sets: [...new Set(sets)] }
}

// each merged group's path, checked to be { group: [class set, ...] } over the index's own class sets. an index named
// before merged groups has none
function mergedGroups(merges: unknown, classSets: Set<unknown>): { paths: string[] } | { reason: string } {
  if (merges === undefined) {
    return { paths: [] }
  }

  if (!isRecord(merges)) {
    return { reason: "the set index's merges are not merged groups by path" }
  }

  for (const [group, members] of Object.entries(merges)) {
    if (parseArtPath(group)?.kind !== 'art') {
      return { reason: `the set index merges into ${group.slice(0, 100)}, not a set` }
    }

    if (!Array.isArray(members) || members.length === 0 || !members.every((member) => classSets.has(member))) {
      return { reason: `the set index merges ${group} from something other than its class sets` }
    }
  }

  return { paths: Object.keys(merges) }
}

// each effect's path, by the file and symbol it is drawn from. an index named before effects has none
function effectPaths(effects: unknown): { paths: string[] } | { reason: string } {
  if (effects === undefined) {
    return { paths: [] }
  }

  if (!isRecord(effects)) {
    return { reason: "the set index's effects are not art files by symbol" }
  }

  const paths: string[] = []

  for (const [symbol, path] of Object.entries(effects)) {
    if (typeof path !== 'string' || parseArtPath(path)?.kind !== 'art') {
      return { reason: `the set index names ${String(path).slice(0, 100)} for ${symbol.slice(0, 100)}, not an effect` }
    }

    paths.push(path)
  }

  return { paths }
}

// a format fits the smallint it is kept in, as the worker's reported formats do
function isFormat(format: unknown): format is number {
  return typeof format === 'number' && Number.isInteger(format) && format >= 1 && format <= 32767
}

// each class set's name, or null when classes isn't { class: { animation: { set, bones } } }
function classSetNames(classes: Record<string, unknown>): unknown[] | null {
  const names: unknown[] = []

  for (const animations of Object.values(classes)) {
    if (!isRecord(animations)) {
      return null
    }

    for (const classSet of Object.values(animations)) {
      if (!isRecord(classSet)) {
        return null
      }

      names.push(classSet.set)
    }
  }

  return names
}

// a set's path (art/<fingerprint>.json), or one of the index's words for a row without a set
function isSetName(name: unknown): boolean {
  if (typeof name !== 'string') {
    return false
  }

  return NOT_A_SET.has(name) || parseArtPath(name)?.kind === 'art'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
