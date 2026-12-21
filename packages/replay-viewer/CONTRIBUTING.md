# Working on @brawltome/replay-viewer

The README is what npm shows partners. Notes for working on the package itself go here.

## Demo

`bun run --filter @brawltome/replay-viewer demo` serves a page at http://127.0.0.1:3300 that plays
a recorded ranked 2v2 through a stand-in for a partner's route, in the art on art.brawltome.app. From the address:

- `?match=duel` plays a 1v1, `?wait=20` answers drawing for 20 seconds first
- `?state=parsing`, `drawing` or `failed` (with `&reason=no-timeline` and the like) holds a state; `missing` and
  `broken` show a route that answers 404 or 500
- `?overlays=trail,path,inputs`, `?step=2400` and `?play` set up playback

`bun demo/scripts/fetch-fixture.ts` fetches the recorded matches again from the live API, with the key in
`BRAWLTOME_KEY_FILE`.

## Publishing

See "The published replay packages" in the repo's `CONTRIBUTING.md`.
