import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { ArtMap } from './art-client'
import { isRecord } from './json'

// one art job's files under the work folder, all named after the job so they go together: the line, the --have list,
// the manifest, the patch's set index, and a store folder in the export's layout holding what the job downloaded and
// what the export wrote

export type JobFiles = { line: string; have: string; manifest: string; index: string; store: string }

// the folders the export writes into a store, in the rounds their files are sent in: a file goes after the files it
// names, as the api refuses a map file or a set whose sheets it doesn't hold yet. a set index goes last of all
const UPLOAD_ROUNDS = [['sheets', 'anims'], ['art'], ['maps'], ['sets']]
const STORE_FOLDERS = UPLOAD_ROUNDS.flat()

// a file in a store, as the export names it; checked before the worker reads or writes any path it was handed
const STORE_PATH = /^(art|maps|sheets|anims|sets)\/[0-9a-f]+\.(json|webp|bin)$/

const SET_INDEX_PATH = /^sets\/[0-9a-f]{32}\.json$/

export function isStorePath(path: string): boolean {
  return STORE_PATH.test(path)
}

// a patch's set index is sets/<32 hex digits of its sha256>.json
export function isSetIndexPath(path: string): boolean {
  return SET_INDEX_PATH.test(path)
}

export function jobFiles(artDir: string, jobId: string): JobFiles {
  return {
    line: join(artDir, `${jobId}.line`),
    have: join(artDir, `${jobId}.have`),
    manifest: join(artDir, `${jobId}.manifest.json`),
    index: join(artDir, `${jobId}.sets.json`),
    store: join(artDir, `${jobId}.store`),
  }
}

export function removeJobFiles(artDir: string, jobId: string): void {
  if (!existsSync(artDir)) {
    return
  }

  for (const name of readdirSync(artDir)) {
    if (name.startsWith(jobId)) {
      rmSync(join(artDir, name), { recursive: true, force: true })
    }
  }
}

// one path a line, as the export reads --have
export function writeHave(files: JobFiles, paths: string[]): void {
  writeFileSync(files.have, paths.map((path) => `${path}\n`).join(''))
}

export function writeStoreFile(store: string, path: string, bytes: Uint8Array): void {
  mkdirSync(dirname(join(store, path)), { recursive: true })
  writeFileSync(join(store, path), bytes)
}

// by path in the bucket, sheets/<hash>.webp
export function listStore(store: string): string[] {
  return STORE_FOLDERS.flatMap((folder) => {
    const folderPath = join(store, folder)

    if (!existsSync(folderPath)) {
      return []
    }

    return readdirSync(folderPath)
      .map((name) => `${folder}/${name}`)
      .filter(isStorePath)
  })
}

// the files only one match draws with, which go in its art pack: its animation packs, and the art groups the plan
// didn't name, which the render cut down from the patch's sets. a planned group is drawn the same for other matches
export function ownPathsIn(paths: string[], planned: string[]): string[] {
  const plannedPaths = new Set(planned)

  return paths.filter((path) => path.startsWith('anims/') || (path.startsWith('art/') && !plannedPaths.has(path)))
}

// the paths split into rounds, each to be stored before the next is sent
export function uploadRounds(paths: string[]): string[][] {
  return UPLOAD_ROUNDS.map((folders) => paths.filter((path) => folders.some((folder) => path.startsWith(`${folder}/`))))
}

export function readStoreMaps(store: string): ArtMap[] {
  return listStore(store)
    .filter((path) => path.startsWith('maps/'))
    .map((path) => {
      const map: unknown = JSON.parse(readFileSync(join(store, path), 'utf8'))

      if (!isRecord(map) || typeof map.mapId !== 'number' || typeof map.patch !== 'string') {
        throw new Error(`read the store's map file ${path}: it names no map id and patch`)
      }

      return { patch: map.patch, mapId: map.mapId, path }
    })
}

// the index's words for a row that needs no set of its own
const NOT_A_SET: ReadonlySet<unknown> = new Set(['nothing to draw', 'draw per look'])

// null for a file that isn't there, isn't json or isn't an object
function readJsonRecord(path: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'))

    return isRecord(value) ? value : null
  } catch {
    return null
  }
}

// every set and effect the index names (SetIndex in the export's src/format.ts); an index named before effects has
// none. null when the file isn't an index or names one outside the store layout
export function readIndexSets(indexFile: string): string[] | null {
  const index = readJsonRecord(indexFile)

  if (!index || !isRecord(index.skins) || !isRecord(index.weaponSkins) || !isRecord(index.classes)) {
    return null
  }

  const effects = index.effects ?? {}

  if (!isRecord(effects)) {
    return null
  }

  const names = [...Object.values(index.skins), ...Object.values(index.weaponSkins), ...classSetNames(index.classes)]
  const sets = [...names.filter((name) => !NOT_A_SET.has(name)), ...Object.values(effects)]

  if (!sets.every(isSetPath)) {
    return null
  }

  return [...new Set(sets)]
}

// the merged class groups of the index (merges in SetIndex), each with the class sets it holds; empty for an index
// named before merged groups, null when they aren't { group: [class set, ...] } in the store layout
export function readIndexMerges(indexFile: string): Map<string, string[]> | null {
  const index = readJsonRecord(indexFile)

  if (!index) {
    return null
  }

  if (index.merges === undefined) {
    return new Map()
  }

  if (!isRecord(index.merges)) {
    return null
  }

  const merges = new Map<string, string[]>()

  for (const [group, members] of Object.entries(index.merges)) {
    if (!isSetPath(group) || !Array.isArray(members) || !members.every(isSetPath)) {
      return null
    }

    merges.set(group, members)
  }

  return merges
}

// as render --sets checks it: the sets' format and the sha256 of the game's BrawlhallaAir.swf; null when the file isn't
// a json object
export function readIndexOrigin(indexFile: string): { format: unknown; game: unknown } | null {
  const index = readJsonRecord(indexFile)

  if (!index) {
    return null
  }

  return { format: index.format, game: index.game }
}

// each class set's name; anything that isn't { class: { animation: { set } } } gives a null, which isn't a set
function classSetNames(classes: Record<string, unknown>): unknown[] {
  const names: unknown[] = []

  for (const animations of Object.values(classes)) {
    if (!isRecord(animations)) {
      names.push(null)
      continue
    }

    for (const classSet of Object.values(animations)) {
      names.push(isRecord(classSet) ? classSet.set : null)
    }
  }

  return names
}

function isSetPath(name: unknown): name is string {
  return typeof name === 'string' && name.startsWith('art/') && isStorePath(name)
}
