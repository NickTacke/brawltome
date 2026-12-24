# @brawltome/game-core

Runs the real Brawlhalla one step at a time, without a picture: hold buttons, step, read what happened. It runs in a
browser's worker, Node and Bun.

Not published yet. [`@brawltome/game-player`](../game-player) is the ready React player built on it.

```ts
import { buttonsOf, createStringCounter, openGame, play } from '@brawltome/game-core'
import { urlFiles } from '@brawltome/game-core/node'

const game = await openGame(urlFiles('https://games.example.com/11.00/'))
const strings = createStringCounter()

await game.restIsIn

const script = {
  start: { 1: { weapon: 'Hammer' }, 2: { damage: 50 } },
  presses: [
    { buttons: buttonsOf('dlight'), at: 2 },
    { buttons: buttonsOf('slight'), at: 24 },
  ],
  steps: 100,
}

for (const moment of play(game, script)) {
  const string = strings.read(moment)

  if (string) {
    console.log(moment.step, string.hits, string.damage)
  }
}
```

[`scripts/find-combos.ts`](scripts/find-combos.ts) uses it to find what is true after a dlight.

## The game

`openGame(files)` gives a game with two players standing in it. A step is 16 ms of the game and takes about 3 ms to
play. The same buttons after the same reset always play out the same.

| | |
| --- | --- |
| `game.reset(start?)` | back to the beginning, with a `weapon` and `damage` for each player if you like. It gives the first moment |
| `game.give(slot, { weapon, damage })` | the same halfway through, such as for a player who respawned and lost both |
| `game.hold(slot, buttons)` | what a player holds from now on. The first player is slot 1, on the left. `{ isNeutralFirst: false }` turns off the game's "Prioritize neutral over side" |
| `game.step()` | one step on, as a moment |
| `game.about` | the patch, the players and the weapons each can start with |
| `game.restIsIn` | a promise of whether `rest.bin` came in. Wait for it before a loop that waits for nothing else, or the game stops for each piece it lacks |
| `game.restart()` | for a game that crashed, which a reset doesn't help. Reset it after |
| `game.close()` | gives back its memory, about 1.4 GB, and whatever its files hold |

A moment has the `step`, both `players` (place, weapon, move, damage, stunned, in the air and so on), the `events` of
that step such as attacks and hits, and the `look`, which is everything the game said about the step.

A match ends when a player has no stocks left (`moment.isOver`) or its three minutes are over. Soon after, `step` throws
a `GameStopped` with `reason: 'over'`, and a reset starts it again. With `reason: 'crashed'` something went wrong inside
the game, such as a piece of its memory that couldn't be loaded, and it takes a restart. A game that was closed stays
`closed`.

Two moments take seconds, so reset before them: 28 steps after `moment.isOver` the game writes its replay, and in the
last 1000 of the `game.about.steps` a match has, its biggest table grows.

## On top of it

| | |
| --- | --- |
| `play(game, { start, presses, steps })` | resets and plays a list of presses, a moment at a time. Stop whenever you like |
| `createStringCounter()` | give it every moment, and it says what string the first player is on, how much it did, and whether each hit was true. It starts anew with the next play |
| `buttonsOf(input)` | the buttons for `dlight`, `sair`, `jump` and so on, toward an opponent on the right. `isInput(text)` says whether it is one of them |

A hit is true when the other player had no step to dodge in: they were in hitstun, or out of it for at most two steps,
as a dodge only protects from its second.

## Where the files come from

The package holds no part of the game. It takes the files from

- `webFiles(address)` in a browser. This only works in a worker, as the game can't wait for a promise halfway through a
  step.
- `urlFiles(address)` or `folderFiles(folder)` from `@brawltome/game-core/node` everywhere else.

| File | |
| --- | --- |
| `game.json` | what `game.about` gives, and the `format` of the files. Files of another format are refused |
| `game.wasm` | the game as WebAssembly |
| `save.bin` | the part of the started game's memory that every fight needs |
| `more.bin` | the part that some do |
| `rest.bin` | what hardly any fight needs, such as every name the game knows. It comes in while the game is on |
| `whole/<piece>.bin` | all of that memory in pieces of 256 KB, for the odd one the others lack |

They compress well: the first four are about 11 MB together, `rest.bin` is another 15 MB, and a piece is about 30 KB. The
memory is 1.4 GB, so nobody reads all pieces.

## Inside

- **Owns** the game's memory (`paged-memory.ts`, `block-map.ts`, `pack.ts`, `pack-reader.ts`, `load-rest.ts`), the calls into it
  (`module.ts`), and what they mean (`moment.ts`, `string-counter.ts`, `buttons.ts`).
- **Exposes** `src/index.ts`, and `src/node/index.ts` for everything that needs Node.
- **Depends on** `@brawltome/replay-core` for the shape of a step's look and the names of moves.
