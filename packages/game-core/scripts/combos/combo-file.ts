// the files a game's address has for its combos: one for each, and a list of them all
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AboutGame, Look } from '../../src'
import { readAbout } from '../../src/internal'
import type { WrittenPress } from './pressing'
import type { Wanted } from './wanted'
import type { Windows } from './windows'
import { tightestOf } from './windows'

// a timing that holds against everyone at a damage, as the steps its inputs are pressed on
export type Proof = { damage: number; at: number[] }

export type ComboFile = Wanted & {
  // the damages it is true at, from lowest to highest
  trueAt: number[]
  provenAt: Proof[]
  presses: WrittenPress[]
  windows: Windows
  // the step of the opener's last hit, which the windows count from
  openerHitAt: number
  // the moment before the first step, and then one a step
  looks: Look[]
}

export type Summary = Pick<ComboFile, 'id' | 'weapon' | 'inputs' | 'trueAt'>

const listName = 'list.json'
// what a training room shows until it starts is a recording too, but no combo
const notCombos = new Set([listName, 'standing.json'])

const folderOf = (gameFolder: string) => join(gameFolder, 'combos')

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8'))
}

const isRecorded = (value: unknown): value is ComboFile =>
  typeof value === 'object' && value !== null && 'windows' in value && 'provenAt' in value && 'looks' in value

async function readCombo(gameFolder: string, id: string): Promise<ComboFile> {
  const combo = await readJson(join(folderOf(gameFolder), `${id}.json`))

  if (!isRecorded(combo)) {
    throw new Error(`${id}.json wasn't recorded by this script`)
  }

  return combo
}

export async function readCombos(gameFolder: string): Promise<ComboFile[]> {
  const names = await readdir(folderOf(gameFolder))
  const ids = names.filter((name) => name.endsWith('.json') && !notCombos.has(name)).map((name) => name.slice(0, -5))

  return Promise.all(ids.sort().map((id) => readCombo(gameFolder, id)))
}

export const readList = (gameFolder: string): Promise<unknown> => readJson(join(folderOf(gameFolder), listName))

export async function readGame(gameFolder: string): Promise<AboutGame> {
  return readAbout(await readJson(join(gameFolder, 'game.json')))
}

// when the presses after the opener came, from its last hit
export const timingOf = ({ presses, openerHitAt }: ComboFile): number[] =>
  presses.slice(1).map(({ at }) => at - openerHitAt)

const tightest = (combo: ComboFile) => tightestOf(combo.windows, timingOf(combo))

// the weapons in the game's own order, and in each what works earliest and is easiest first
export function listOf(combos: ComboFile[], about: AboutGame): Summary[] {
  const weapons = Object.keys(about.players[0].weapons)
  const placeOf = ({ weapon }: ComboFile) => weapons.indexOf(weapon)

  const inOrder = combos.toSorted(
    (one, other) =>
      placeOf(one) - placeOf(other) ||
      one.trueAt[0] - other.trueAt[0] ||
      tightest(other) - tightest(one) ||
      one.inputs.length - other.inputs.length ||
      one.id.localeCompare(other.id),
  )

  return inOrder.map(({ id, weapon, inputs, trueAt }) => ({ id, weapon, inputs, trueAt }))
}

export const writeCombo = (gameFolder: string, combo: ComboFile): Promise<void> =>
  writeFile(join(folderOf(gameFolder), `${combo.id}.json`), JSON.stringify(combo))

// of every combo that is there now
export async function writeList(gameFolder: string): Promise<void> {
  const list = listOf(await readCombos(gameFolder), await readGame(gameFolder))

  await writeFile(join(folderOf(gameFolder), listName), JSON.stringify(list))
}
