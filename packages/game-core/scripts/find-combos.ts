// finds what is true after a dlight: every follow-up at every timing, in the real game. an opponent who stands still
// and doesn't steer is the easiest there is, so a true one here is a candidate and not yet a proof
//   bun scripts/find-combos.ts <folder or address of a game's files> [weapon] [damage]
import type { Input, Press, StringSoFar } from '../src'
import { buttonsOf, createStringCounter, openGame, play } from '../src'
import { folderFiles, urlFiles } from '../src/node'

const [source, weapon = 'Hammer', damage = '0'] = process.argv.slice(2)

if (!source) {
  throw new Error('find-combos.ts <folder or address> [weapon] [damage]')
}

type Candidate = { name: string; move: string; presses: Press[] }

const dlight: Press = { buttons: buttonsOf('dlight'), at: 2 }
// toward the opponent until something else is pressed, and with it
const walk: Press = { buttons: ['right'], at: 6, until: 100 }

const from = (first: number, last: number, by: number) =>
  Array.from({ length: Math.floor((last - first) / by) + 1 }, (_, index) => first + index * by)

const onGround = (['nlight', 'slight', 'dlight'] satisfies Input[]).flatMap((move): Candidate[] =>
  from(20, 44, 2).map((at) => ({
    name: `dlight → ${move}`,
    move,
    presses: [dlight, { ...walk, until: at }, { buttons: buttonsOf(move), at }],
  })),
)

const inAir = (['nair', 'sair', 'dair', 'rec', 'gp'] satisfies Input[]).flatMap((move): Candidate[] =>
  from(20, 40, 4).flatMap((jumpAt) =>
    from(3, 15, 6).map((later) => ({
      name: `dlight → jump ${move}`,
      move,
      presses: [
        dlight,
        { ...walk, until: jumpAt + later },
        { buttons: buttonsOf('jump'), at: jumpAt },
        { buttons: buttonsOf(move), at: jumpAt + later },
        { ...walk, at: jumpAt + later + 3 },
      ],
    })),
  ),
)

const game = await openGame(URL.canParse(source) ? urlFiles(source) : folderFiles(source))

await game.restIsIn

const start = { 1: { weapon }, 2: { damage: Number(damage) } }

function stringOf(presses: Press[]): StringSoFar | undefined {
  const counter = createStringCounter()
  let string: StringSoFar | undefined
  let freeSteps = 0

  for (const moment of play(game, { start, presses, steps: 100 })) {
    string = counter.read(moment) ?? string
    freeSteps = string && !moment.players[2].isStunned ? freeSteps + 1 : 0

    // nothing after this can be true
    if ((string && string.hits.length > 1) || freeSteps > 3) {
      break
    }
  }

  return string
}

const timings = new Map<string, number>()

for (const { name, move, presses } of [...onGround, ...inAir]) {
  const [first, second] = stringOf(presses)?.hits ?? []

  if (first?.move === 'dlight' && second?.move === move && second.isTrue) {
    timings.set(name, (timings.get(name) ?? 0) + 1)
  }
}

for (const [name, count] of timings) {
  console.info(`${name}: true at ${count} of its timings`)
}
