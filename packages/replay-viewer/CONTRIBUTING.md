# Working on @brawltome/replay-viewer

The README is what npm shows partners. Notes for working on the package itself go here.

## Demo

`bun run --filter @brawltome/replay-viewer demo` serves a page at http://127.0.0.1:3300 that plays
a recorded match. `?overlays=trail,path,inputs`, `?step=2400` and `?play` set it up from the address.

## Publishing

Publish `@brawltome/replay-core` first when the viewer needs a new version of it. Bump `version` in `package.json`,
merge, then push the tag `replay-viewer-v<version>` on that commit: `.github/workflows/replay-viewer-publish.yml` stages
it on npm with provenance. It goes live once a maintainer approves it under Staged Packages on npmjs.com (or
`npm stage approve <id>`), with 2FA.
