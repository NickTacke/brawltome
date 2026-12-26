# @brawltome/game-player

A React component that shows a Brawlhalla combo, or an [exercise](#exercises), and lets people try it themselves, in the
real game, in their browser. Without either it is a training room.

[See it on BrawlTome's Learn page](https://brawltome.app/learn).

## Install

```sh
npm i @brawltome/game-player
```

React 18.2 or 19 is a peer dependency.

## Example

```tsx
import { GamePlayer } from '@brawltome/game-player'

const gameUrl = 'https://game.brawltome.app/11.00.7/'

<GamePlayer gameUrl={gameUrl} combo="sword-dlight-jump-sair" />
<GamePlayer gameUrl={gameUrl} exercise="recover" />
<GamePlayer gameUrl={gameUrl} weapon="Hammer" opponent="dodges out" damage={60} />
```

It loops the combo until someone clicks it. Then it stands still while the ring in its middle fills with the loading
game, and the game goes on from the same start. The keys below light up as they get through the combo, and it says
[how it went](#what-it-says). Escape or a click elsewhere gives the keys back to the page, and R starts over. On a phone
it only shows the combo. When a server rendered the page, a click from before its script was ready starts the game too.

Another `combo` goes on where the one before was: somebody who plays goes on playing without a click or a reload, and
somebody who watches keeps the old picture until the new one is there. So one player can show a whole list, given to it
as `children`: a click on the list then doesn't end the try. A combo that doesn't load says so, and a click tries it
again.

In the training room the opponent comes back to the stage by themselves. Their damage adds up while you attack, and goes
back to the damage that was chosen after two seconds without an attack. Another damage or opponent goes on from where
they are, another weapon starts over. Whoever is knocked out respawns like in the game. It only starts over by itself
after a player's third knockout, or after about two minutes, as the match under it ends.

## What it says

The first of these that fits, with the inputs judged in their order:

| | |
| --- | --- |
| `Starts with dLight` | the first hit was another move |
| `Landed` | every move hit, the game counted them true, and every press fell in its window |
| `No jump` | that input never came |
| `Jump 4 frames early`, `sAir 2 frames late` | the first press outside its window. `Jump too early` when it was off by more than 15 |
| `nAir, not sAir` | the presses were in time, and another move came out |
| `sAir 3 frames late` | the presses were in time, and the game still counted the other player free before that hit |
| `sAir missed` | anything else |

It stands under the keys, never on the picture, and stays there a little dimmer during the next try.

The windows are measured, with a direction held until the next press and the last one until the hit. Somebody who lets
go of it sooner can be a frame off. Combos without `windows` are judged by the game's own count alone, which can't tell
early from late.

`onVerdict` gets the text and its `kind`: `landed`, `late` when everything hit but not in time, and `dropped`.
`inputName('sair')` is the `sAir` it shows.

## Exercises

Something to practise that isn't a combo: a start, somebody who does one thing, and a rule that says when it is done. A
try goes there unseen, is over on the step it is decided, and stands at the start again by itself. A start in mid-air
stands still for half a second first, or waits for a press when nobody did anything the last time. A try nobody touched
says nothing.

| `exercise` | Rule | A try at it |
| --- | --- | --- |
| `recover` | `back on the stage` | lands on it again. `Fell with a jump left` when it doesn't, or `Fell without using Rec` |
| `punish` | `hit during their signature` | starts to hit from the step the signature can hit until they can move again, and does 20 damage or more before they could dodge, without being hit |
| `dodge-read`, `dodge-read-any` | `hit after their dodge` | hits, lets them dodge out of it, and hits again before they have been on the ground for 0.2 s |

A rule looks at what happened in the game, never at which buttons were pressed, so another way to the same result
counts. In a clone of [the repo](https://github.com/NickTacke/brawltome), `bun scripts/record-exercises.ts <folder>`
plays every exercise in `scripts/exercises/wanted.ts` in the game, the right tries and the wrong ones, and writes the
files. With `--check` it only plays them.

## Props

| Prop | |
| --- | --- |
| `gameUrl` | the address of the game's files, one for each patch |
| `combo` | the id of a combo that address has; `loadCombos(gameUrl)` lists them. Without one it is free play |
| `exercise` | the id of an exercise that address has, in place of a combo |
| `startsPlaying` | plays as soon as it shows something new, for a page where a click elsewhere picked it |
| `poster` | a picture to show until its own is there, 16 by 9 |
| `isPreloaded` | loads the game's files, about 21 MB, once the player shows something, so the first click starts sooner. Off by default, and never on a phone or for who asked their browser to save data |
| `keys` | a `KeyboardEvent.code` for each button, `DEFAULT_KEYS` if left out. The arrows with Z, X, C and V, and a controller, always work too |
| `isNeutralFirst` | the game's "Prioritize neutral over side", on by default |
| `speed` | 1 is the game's own speed. The recording and its lit keys follow it too, from where they are |
| `weapon`, `damage`, `opponent` | for free play: what the player holds, `Sword` or `Hammer` in BrawlTome's files, the opponent's damage in percent, and one of `OPPONENTS` |
| `onString`, `onVerdict`, `onError` | every hit with the string it is part of, how a try went, and what failed |
| `aside` | what goes at the end of the line of its keys, in place of `3 of 5 landed` |
| `className`, `style` | for the element around all of it |
| `children` | a page's own controls for the player. A click on them keeps the game going, and what is typed in a text field isn't for the game. A list is for the mouse, as the game has the keys |

`onError` also tells of what the player gets over by itself, such as a game that crashed and started again.

The component is for the browser. A server can render it, and call `loadCombos` and the rest itself.
`loadCombos` takes a signal, for a time limit.

`GameLoop` is the picture alone, looping while it is in view, for a page that shows several. It takes `gameUrl` with a
`combo` or an `exercise`, and `isPreloaded`. It can't be played.

## Controllers

A controller has the buttons Brawlhalla gives it. All that are connected play, next to the keyboard.

| Button | |
| --- | --- |
| left stick, d-pad | move and aim |
| A | jump |
| X | light attack |
| Y, B | heavy attack |
| LB, RB | throw |
| LT, RT | dodge |

One the browser has no standard layout for only counts when no other is connected, and its buttons can be in another
order. In a frame that may not use controllers the keyboard still plays.

## Colours

Set these on the player or any parent.

| Property | |
| --- | --- |
| `--btg-text`, `--btg-muted` | the text, and the text that matters less |
| `--btg-background`, `--btg-radius` | behind the picture, and its corners |
| `--btg-control` | the keys |
| `--btg-accent` | the line around a player that has the keyboard's focus |
| `--btg-good`, `--btg-bad` | a combo that landed, and one that dropped |

## One game for the whole page

A game takes about 900 MB of memory while someone plays, so a page has one, however many players it shows. It starts at
the first click, and each click after that hands it to another player. The rest loop a recording of a few hundred
kilobytes. A player that is scrolled out of view does nothing. The game goes ten seconds after the last player did.

## What the address has to serve

The package holds no part of the game. Everything of it comes from `gameUrl`. BrawlTome serves
`https://game.brawltome.app/11.00.7/` for any site, and what is there never changes. An address of your own needs:

- the files of [`@brawltome/game-core`](https://github.com/NickTacke/brawltome/tree/master/packages/game-core#where-the-files-come-from)
- `art/`, the art of both players and the map, with its `manifest.json`
- `combos/list.json` and `combos/<id>.json`, with `combos/standing.json` for free play before it starts. The game's core
  [records and checks them](https://github.com/NickTacke/brawltome/tree/master/packages/game-core#recording-combos)
- `exercises/<id>.json`, for the exercises a page shows

The files need `Access-Control-Allow-Origin` for the site. A site with a content security policy allows
`worker-src blob:`, `script-src 'wasm-unsafe-eval'` and `style-src 'unsafe-inline'`, and the address in `connect-src`.

## Inside

- `src/game/` is the game's own thread: how many steps a picture takes, the opponent, and the one game a page shares.
- `src/combo/` loads the combos, counts how far a try got and says how it went. Which button went into the game on which
  step comes from the game's thread, as a page's own clock is too coarse for windows of a few steps.
- `src/exercise/` loads the exercises, and has what the other player does in one and a judge for each rule. Both run on
  the game's thread, so nothing is missed between two pictures.
- `src/picture/` turns a step of the game into a moment `@brawltome/match-drawing` can draw, and fills in the pictures
  between two steps. Only where everybody is gets filled in: a new pose shows at once, so a press is seen sooner.
- `src/player/` ties those together on a canvas. `src/GamePlayer.tsx` is the component around it, with its parts in
  `src/ui/`.
- **Depends on** `@brawltome/game-core` for the game, `@brawltome/replay-core`, and `@brawltome/match-drawing`, which
  the build bundles in with the worker's code.

In a clone of the repo `bun run demo` shows every combo at <http://127.0.0.1:3310>, and free play at `/?free`. It takes the files from
`bun demo/scripts/serve-files.ts <folder>`.

## License

MIT, for the package. The game's files aren't part of it: they are Blue Mammoth Games' own.
