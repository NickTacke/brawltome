# @brawltome/match-drawing

Draws one moment of a match on a 2D canvas: the level, the players, the objects and what the game or a page shows over
them. It has no React and keeps no time, so a replay and a game that is being played can both use it.

Not published. `@brawltome/replay-viewer` and `@brawltome/game-player` bundle it into their builds, and the site draws
the match moments of its Learn page with it.

- **Owns** the frame (`drawFrame`, `drawStill`), the art it draws with (`brawltomeArt`, and `standInArt` for a match
  whose art isn't there yet), what it works out once per match (`prepareMatch`), the overlays, and the players' colours
  and names.
- **Waits** for a match that opens with its own art: `brawltomeArt` has the first five seconds loaded before it draws
  anything, and after that a frame that misses a player's art returns `false`, so the page can hold the clock. When
  nothing has arrived for four seconds (twelve before the first whole frame), or it has stood still for ten, it plays
  on and never waits again.
  Objects and sidekicks never hold it. A match that began with `standInArt` never waits, its players change over one by one.
- **Exposes** `src/index.ts`, and for tests `./testing`: a canvas that remembers what was drawn and a short match.
- **Depends on** `@brawltome/replay-core` for where everything is at a step, and `@brawltome/replay-art` for the art
  files.
