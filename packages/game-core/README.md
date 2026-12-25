# @brawltome/game-core

Runs the real Brawlhalla one step at a time, without a picture: hold buttons, step, read what happened. It runs in a
browser's worker, Node and Bun.

Not published yet. [`@brawltome/game-player`](../game-player) is the ready React player built on it.

```ts
import { buttonsOf, createStringCounter, openGame, play, urlFiles } from '@brawltome/game-core'

const game = await openGame(urlFiles('https://games.example.com/11.00/'))
const strings = createStringCounter()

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
| `game.restart()` | for a game that crashed, which a reset doesn't help. Reset it after |
| `game.close()` | gives back its memory |

A moment has the `step`, both `players` (place, weapon, move, damage, stunned, in the air and so on), the `events` of
that step such as attacks and hits, and the `look`, which is everything the game said about the step.

A match ends when a player has no stocks left (`moment.isOver`) or its three minutes are over. Soon after, `step` throws
a `GameStopped` with `reason: 'over'`, and a reset starts it again. With `reason: 'crashed'` something went wrong inside
the game, and it takes a restart. A game that was closed stays `closed`.

Reset it within 28 steps after `moment.isOver`: then the game plays on to the end of the match in one step and writes its
replay, which takes a third of a second or more.

## On top of it

| | |
| --- | --- |
| `play(game, { start, presses, steps })` | resets and plays a list of presses, a moment at a time. Stop whenever you like |
| `createStringCounter()` | give it every moment, and it says what string the first player is on, how much it did, and whether each hit was true. It starts anew with the next play |
| `buttonsOf(input)` | the buttons for `dlight`, `sair`, `jump` and so on, toward an opponent on the right. `isInput(text)` says whether it is one of them |

A hit is true when the other player had no step to dodge in: they were in hitstun, or out of it for at most two steps,
as a dodge only protects from its second.

## Where the files come from

`openGame(files, { onLoaded })` tells how much of them is in, in whole percents, for files that come from an address.

The package holds no part of the game. It takes the files from `urlFiles(address)`, or in Node and Bun also from
`folderFiles(folder)` of `@brawltome/game-core/node`.

| File | |
| --- | --- |
| `game.json` | what `game.about` gives, and the `format` of the files. Files of another format are refused |
| `game.wasm` | the game as WebAssembly |
| `save.bin` | the memory of the game, saved with a match about to start. It only goes with the `game.wasm` that made it |

They are about 21 MB together, compressed. In memory the game takes 512 MB, and what it starts over from another 210 MB.
Opening and stepping keep a thread busy, so in a browser give the game a worker.

## Inside

- **Owns** the game's memory (`saved-memory.ts`), the calls into it (`module.ts`), and what they mean
  (`moment.ts`, `string-counter.ts`, `buttons.ts`).
- **Exposes** `src/index.ts`, and `src/node/index.ts` for everything that needs Node.
- **Depends on** `@brawltome/replay-core` for the shape of a step's look and the names of moves.
