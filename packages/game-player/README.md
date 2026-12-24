# @brawltome/game-player

A React component that shows a Brawlhalla combo and lets people try it themselves, in the real game, in their browser.
Without a combo it is a training room.

Not published yet.

```tsx
import { GamePlayer } from '@brawltome/game-player'

<GamePlayer gameUrl="https://games.example.com/11.00/" combo="sword-dlight-jump-sair" />
<GamePlayer gameUrl="https://games.example.com/11.00/" weapon="Hammer" opponent="dodges out" damage={60} />
```

It loops the combo until someone clicks it. Then the game goes on from the same start, and says whether the combo
landed, how long they were free, or what went wrong. Escape or a click elsewhere gives the keys back to the page, and R
starts over. On a phone it only shows the combo.

## Props

| Prop | |
| --- | --- |
| `gameUrl` | the address of the game's files, one for each patch |
| `combo` | the id of a combo that address has; `loadCombos(gameUrl)` lists them. Without one it is free play |
| `keys` | a `KeyboardEvent.code` for each button, `DEFAULT_KEYS` if left out. The arrows with Z, X and C, and a controller, always work too |
| `isNeutralFirst` | the game's "Prioritize neutral over side", on by default |
| `speed` | 1 is the game's own speed |
| `weapon`, `damage`, `opponent` | for free play: what the player holds, the opponent's damage in percent, and one of `OPPONENTS` |
| `onString`, `onVerdict`, `onError` | every hit with the string it is part of, how a try at the combo went, and what failed |
| `children` | a page's own controls for the player. A click on them keeps the game going |

Colours are the `--btg-` custom properties in `src/ui/styles.ts`, set on the player or any parent.

## One game for the whole page

A game takes about 800 MB of memory while someone plays, so a page has one, however many players it shows. It loads at
the first click, and each click after that hands it to another player. The rest loop a recording of a few hundred
kilobytes. A player that is scrolled out of view does nothing.

## What the address has to serve

The package holds no part of the game. Everything of it comes from `gameUrl`:

| File | |
| --- | --- |
| `game.json` | the patch, the two players' names, and the animation class of each weapon |
| `game.wasm` | the game as WebAssembly |
| `save.bin` | the part of the started game's memory that play begins with |
| `more.bin` | the part that comes in during play |
| `whole.bin` | all of that memory. The odd piece the other two lack is taken from it, with a `Range` request |
| `art/` | the art of both players and the map, with its `manifest.json` |
| `combos/list.json`, `combos/<id>.json` | the combos, and `combos/standing.json` for free play before it starts |

The files need `Access-Control-Allow-Origin` for the site. The first four compress well, and `whole.bin` must stay
uncompressed for its ranges. A site with a content security policy allows `worker-src blob:` and
`script-src 'wasm-unsafe-eval'`.

## Inside

- `src/game/` is the game's own thread: the saved memory, the steps, the opponent, and the one game a page shares.
- `src/combo/` works out strings, whether they were true, and how a try went.
- `src/picture/` turns a step of the game into a moment `@brawltome/replay-drawing` can draw, and fills in the pictures
  between two steps.
- `src/player/` ties those together on a canvas, and `src/GamePlayer.tsx` is the component around it.
- **Depends on** `@brawltome/replay-core`, and on `@brawltome/replay-drawing`, which the build bundles in with the
  worker's code.

`bun run demo` shows every combo at <http://127.0.0.1:3310>, and free play at `/?free`. It takes the files from
`bun demo/scripts/serve-files.ts <folder>`.
