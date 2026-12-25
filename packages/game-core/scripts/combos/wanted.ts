// what to record: the combos somebody wrote down
import { readFile } from 'node:fs/promises'
import type { Input } from '../../src'
import { isInput } from '../../src'

export type Wanted = {
  id: string
  weapon: string
  // what the other player starts at, in percent
  damage: number
  // what to press, in order
  inputs: Input[]
  // what has to hit, in order
  moves: string[]
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const isTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((one) => typeof one === 'string')

function readOne(value: unknown): Wanted {
  if (!isRecord(value) || typeof value.id !== 'string') {
    throw new Error('a wanted combo has no id')
  }

  const { id, weapon, damage, inputs, moves } = value

  if (typeof weapon !== 'string' || typeof damage !== 'number' || !isTexts(inputs) || !isTexts(moves)) {
    throw new Error(`${id} needs a weapon, a damage, inputs and moves`)
  }

  const unknown = inputs.find((input) => !isInput(input))

  if (unknown !== undefined) {
    throw new Error(`${id} has an input nobody knows: ${unknown}`)
  }

  return { id, weapon, damage, inputs: inputs.filter(isInput), moves }
}

export async function readWanted(path: string): Promise<Wanted[]> {
  const list: unknown = JSON.parse(await readFile(path, 'utf8'))

  if (!Array.isArray(list)) {
    throw new Error(`${path} holds no list`)
  }

  return list.map(readOne)
}
