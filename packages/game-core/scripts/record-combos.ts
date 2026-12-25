// records combos for a game's address: how each looks, when its presses may fall and at which damages it is true, all of
// it tried in the real game against someone who stands and everyone who tries to get out
//   bun scripts/record-combos.ts <game folder> <wanted.json> <out folder>
//   bun scripts/record-combos.ts --check <folder> [combo ...]
import { existsSync } from 'node:fs'
import { cp, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { openGame } from '../src'
import { folderFiles } from '../src/node'
import { checkCombo } from './combos/check'
import { listOf, readCombos, readGame, readList, writeCombo, writeList } from './combos/combo-file'
import { recordCombo } from './combos/record'
import { readWanted } from './combos/wanted'

const usage = 'record-combos.ts <game folder> <wanted.json> <out folder>, or --check <folder> [combo ...]'

// everything but the combos stays the same
const copied = ['game.json', 'game.wasm.br', 'save.bin.br', 'art', join('combos', 'standing.json')]

async function copyGame(from: string, to: string): Promise<void> {
  await mkdir(join(to, 'combos'), { recursive: true })

  for (const name of copied.filter((one) => !existsSync(join(to, one)))) {
    await cp(join(from, name), join(to, name), { recursive: true })
  }
}

async function record(gameFolder: string, wantedPath: string, outFolder: string): Promise<void> {
  if (resolve(gameFolder) === resolve(outFolder)) {
    throw new Error('a game that is out never changes, so the combos need a folder of their own')
  }

  const wanted = await readWanted(wantedPath)

  await copyGame(gameFolder, outFolder)

  const game = await openGame(folderFiles(gameFolder))

  for (const one of wanted) {
    const combo = recordCombo(game, one, (text) => console.info(`${one.id}: ${text}`))

    await writeCombo(outFolder, combo)
    await writeList(outFolder)
  }
}

async function check(folder: string, ids: string[]): Promise<void> {
  const combos = await readCombos(folder)
  const checked = combos.filter(({ id }) => ids.length === 0 || ids.includes(id))
  const game = await openGame(folderFiles(folder))
  let problems = 0

  const tell = (problem: string) => {
    problems++
    console.error(problem)
  }

  if (!isDeepStrictEqual(await readList(folder), listOf(combos, await readGame(folder)))) {
    tell("list.json isn't the list of these combos")
  }

  for (const combo of checked) {
    const before = problems

    for (const problem of checkCombo(game, combo)) {
      tell(`${combo.id}: ${problem}`)
    }

    console.info(`${combo.id}: ${problems === before ? 'holds' : 'broken'}`)
  }

  if (problems > 0 || checked.length === 0) {
    throw new Error(`${problems} problems in ${checked.length} combos`)
  }
}

const [first, second, third, ...rest] = process.argv.slice(2)

if (first === '--check' && second) {
  await check(second, [third, ...rest].filter(Boolean))
} else if (first && second && third) {
  await record(first, second, third)
} else {
  throw new Error(usage)
}
