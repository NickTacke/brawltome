# Learn

The `/learn` page: one player with the game's true combos beside it, and a training room. The game, its files and how a
try is judged are in [`packages/game-player`](../../../../../packages/game-player).

- `LearnPage.tsx` is the page. What it shows comes from the address (`learn-choice.ts`): `?combo=<id>` or
  `?room=<weapon>`, and the first combo of the list for anything else. Picking replaces the step in the browser's
  history.
- `ComboList.tsx` is the list, in the order of the game's files, with a tab for each weapon and the training room as its
  last row. It is inside the player, as a click on anything else on the page stops the game.
- `TrainingRoom.tsx` is what goes under the picture without a combo, and `PlaySettings.tsx` holds for all of them.
  `play-choices.ts` has their options and what they start at.

The list is beside the picture while the page is at least 58rem wide, and below it in a narrower one.

On a touch screen nobody plays, so there is only the picture and the combos, and a link to the training room opens the
weapon's first combo. Without an address for the game's files, or while they can't be reached, the page says it is
coming soon (`server/load-learn.ts`).
