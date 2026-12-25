# Learn

The `/learn` page: a front with exercises and a codex of combos, and a page for each of them. The game, its files and
how a try is judged are in [`packages/game-player`](../../../../../packages/game-player).

- `LearnPage.tsx` picks the screen from the address (`learn-search.ts`): `?do=` an exercise, `?combo=` a combo that is
  played, `?entry=` a string that is watched in a match, and the front for anything else. On the front `?weapon=`,
  `?starts=` and `?damage=` filter the codex.
- `front/` is the front. Its three pictures loop in one shared game, which is also why a click on one starts at once.
- `practice/` is the page of an exercise, and the list of them. A new one needs its rule and its judge in the game
  player first.
- `codex/` has what is known of each string and how the page words it. Only what the game was asked is called true. The
  rest is counted in matches, and says out of how many.
- `entry/` is the page of a string: `ComboPage.tsx` plays it, `MomentPage.tsx` loops the moment somebody landed it in a
  match, with a bar of how long they were stunned.
- `tries/` keeps the last ten tries of each in this browser.

Everything it shows comes from the game's address (`game-files.ts`): `codex/list.json` with the strings and their
counts, `codex/stills` and `codex/starts` with their pictures, and `codex/moments` with the matches they are watched in.

On a touch screen nobody plays, so everything only loops and there are no tries. Without an address for the game's
files, or while they can't be reached, the page says it is coming soon (`server/load-learn.ts`).
