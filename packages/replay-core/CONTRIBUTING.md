# Working on @brawltome/replay-core

The README is what npm shows partners. Notes for working on the package itself go here.

## Files

| File | What it does |
| --- | --- |
| `src/replay-timeline.ts` | the API's timeline and its conversion to the line shape |
| `src/timeline.ts` | a player's pose and the objects drawn at a step of a replay line |
| `src/state.ts` | a player's status, damage, stocks, move and buttons at a step |
| `src/path.ts` | where a player went between two steps |
| `src/stocks.ts` | a player's lives as spans of steps |
| `src/steps.ts` | reads a line's lists of changes by step |
| `src/tint.ts` | the colour the game draws a player in at a step |
| `src/camera.ts` | the game's camera over a replay line |
| `src/bounds.ts` | camera bounds for a timeline without the level |
| `src/offscreen.ts` | the bubbles the game draws for players out of view |
| `src/clock.ts` | steps and milliseconds |
| `src/planned.ts`, `src/boxes.ts` | the fields bh-native will add, and reading them at a step |
| `src/geometry.ts` | rectangles and matrices |

The files import each other with their `.ts` extension and use only TypeScript that erases to JavaScript, so
brawlhalla-anims' checks can run them unbundled, under Node and in a plain browser. npm gets the bundle in `dist/`;
inside this repo the root `tsconfig.json` points the package name at `src/`.

## Publishing

Bump `version` in `package.json`, merge, then push the tag `replay-core-v<version>` on that commit:
`.github/workflows/replay-core-publish.yml` stages it on npm with provenance. It goes live once a maintainer approves it
under Staged Packages on npmjs.com (or `npm stage approve <id>`), with 2FA. Publish it before a viewer release that
needs the new version.
