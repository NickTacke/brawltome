# @brawltome/match-sound

Plays the game's sounds along with a replay: the hits, moves, announcer, crowd and level music, each at the step the
game asked for it.

Not published. `@brawltome/replay-viewer` bundles it into its build.

- **Owns** what a sound event plays (a random one of a few, by how hard the hit was), the game's mix (how loud each
  kind of sound is, and the music going down under others) and the level music's repeats.
- **Follows** the clock it is given: everything keeps its normal pitch at any speed, and it is silent above 2x, on a
  jump and while the match stands still. The music plays at its own speed and stands still with the match.
- **Loads** nothing until the match plays with its sound on, and then only what the match uses.
- **Exposes** `createMatchSound` in `src/index.ts`.
- **Depends on** the browser's Web Audio, and on a sound library made by brawlhalla-anims' `scripts/sounds.ts`.
