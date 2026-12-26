# @brawltome/game-core

Runs the real Brawlhalla one step at a time, without a picture: hold buttons, step, read what happened. It runs in a
browser's worker, Node and Bun.

[`@brawltome/game-player`](https://github.com/NickTacke/brawltome/tree/master/packages/game-player) is the ready React player built on it, and
[brawltome.app/learn](https://brawltome.app/learn) uses both.

```sh
npm i @brawltome/game-core
```

```ts
import { buttonsOf, createStringCounter, openGame, play, urlFiles } from '@brawltome/game-core'

const game = await openGame(urlFiles('https://game.brawltome.app/11.00.7/'))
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

[`scripts/find-combos.ts`](https://github.com/NickTacke/brawltome/blob/master/packages/game-core/scripts/find-combos.ts) uses it to find what is true after a dlight, and
[`scripts/record-combos.ts`](#recording-combos) to record combos for a page. Both run in a clone of the repo.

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
| `buttonsOf(input)` | the buttons for `dlight`, `sair`, `jump`, `gravity cancel` and so on, toward an opponent on the right. `mainButtonOf(input)` is the one that isn't a direction, and `isInput(text)` says whether it is an input at all |
| `cameOut(event, input)` | whether an event is the first player doing that input |

A hit is true when the other player had no step to dodge in: they were in hitstun, or out of it for at most two steps,
as a dodge only protects from its second.

## Where the files come from

`openGame(files, { onLoaded })` tells how much of them is in, in whole percents, for files that come from an address.

The package holds no part of the game. It takes the files from `urlFiles(address)`, or in Node and Bun also from
`folderFiles(folder)` of `@brawltome/game-core/node`. BrawlTome serves them for any site at
`https://game.brawltome.app/11.00.7/`: patch 11.00, with Bödvar on Sword and Hammer against Cassidy. What is there
never changes, and a newer patch or a fix gets an address of its own.

| File | |
| --- | --- |
| `game.json` | what `game.about` gives, and the `format` of the files. Files of another format are refused |
| `game.wasm` | the game as WebAssembly |
| `save.bin` | the memory of the game, saved with a match about to start. It only goes with the `game.wasm` that made it |

They are about 21 MB together, compressed. In memory the game takes 512 MB, and what it starts over from another 210 MB.
Opening and stepping keep a thread busy, so in a browser give the game a worker.

## Recording combos

In a clone of [the repo](https://github.com/NickTacke/brawltome), from `packages/game-core`:

```
bun scripts/record-combos.ts <game folder> <wanted.json> <out folder>
bun scripts/record-combos.ts --check <folder> [combo ...]
```

The first makes the `combos/` a player shows. `wanted.json` is a list of what to record, each with an `id`, the
`weapon`, the opponent's `damage`, the `inputs` to press and the `moves` that have to hit. The out folder gets a copy of
the game with the new combos in it, and combos already there stay, so a combo can be added later or a list be split over
a few processes. A game that is out never changes, so give new combos a new folder.

Every combo is pressed the same way: the opener on step 24, each button for three steps, a direction until the next
press and the last one until the end. A timing holds when every hit is true against someone who stands and against 16
who react: they steer in 4 ways, mash dodge on the spot and in 8 ways, or mash jump in 3. The recording is the timing
with the most others around it that hold.

| In `combos/<id>.json` | |
| --- | --- |
| `id`, `weapon`, `damage`, `inputs`, `moves` | as they were wanted |
| `presses` | a press for each input: the steps its button is held `at` and `until`, and its buttons as the game's bits |
| `windows` | for each press after the opener, the `first` and `last` step it may fall on `after` the steps of the presses before it. They count from the opener's last hit. A press can have two: the game keeps an early dodge with a direction for ten steps, where it keeps others for three |
| `openerHitAt` | the step of that hit in the recording |
| `trueAt`, `provenAt` | the damages from 0 to 150, in tens, where some timing holds, and that timing |
| `looks` | the recording: the start, and then every step |

`list.json` has the `id`, `weapon`, `inputs` and `trueAt` of all of them: weapons in the game's order, and in each
what is true at the lowest damage and then what is easiest first.

`--check` plays all of it again, also the step before and after every window, and names the combo, damage and opponent
that broke. It takes up to twenty minutes a combo. Recording one takes minutes with two or three presses, and hours with
four.

## Inside

- **Owns** the game's memory (`saved-memory.ts`), the calls into it (`module.ts`), and what they mean
  (`moment.ts`, `string-counter.ts`, `buttons.ts`).
- **Exposes** `src/index.ts`, and `src/node/index.ts` for everything that needs Node. `src/internal.ts` is for
  `@brawltome/game-player` alone and can change in any version.
- **Depends on** `@brawltome/replay-core` for the shape of a step's look and the names of moves.

## License

MIT, for the package. The game's files aren't part of it: they are Blue Mammoth Games' own.
