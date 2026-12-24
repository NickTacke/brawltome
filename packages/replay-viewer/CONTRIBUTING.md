# Working on @brawltome/replay-viewer

The README is what npm shows partners. Notes for working on the package itself go here.

## Demo

`bun run --filter @brawltome/replay-viewer demo` serves a page at http://127.0.0.1:3300 that plays
a recorded ranked 2v2 through a stand-in for a partner's route, in the art on art.brawltome.app. From the address:

- `?match=duel` plays a 1v1, `?wait=20` answers drawing for 20 seconds first
- `?state=parsing`, `drawing` or `failed` (with `&reason=no-timeline` and the like) holds a state; `missing` and
  `broken` show a route that answers 404 or 500
- `?overlays=trail,path,inputs`, `?step=2400` and `?play` set up playback
- `?markers=1910:Axe hit,3592:KO:#e66767` marks steps, `?buttons` adds a button of the page's own and `?theme=cream`
  gives the viewer other colours

`bun demo/scripts/fetch-fixture.ts` fetches the recorded matches again from the live API, with the key in
`BRAWLTOME_KEY_FILE`. Run it when the demo shows a match without its art: a match that is drawn again gets a new art
address, and the one saved here stops working.

## Pictures

The pictures in the package READMEs and the docs are stills of the demo's 1v1, kept in
`apps/api/src/docs/assets/stills/` and served by the API. A README names one by its full address, so npm shows it
too, but only once the API with that picture is deployed.

`bun demo/scripts/take-stills.ts` takes them all again; add names to take a few. It needs the browser once:
`bunx playwright install chromium`. The step, overlays and crop of each still are in the script.

The match has to be one with only Brawlhalla's own characters, skins and maps, and the script gives its players
stand-in names. Another match needs new steps and crops, and new `moments` for the player in the docs, which plays
the same match (`apps/api/src/docs/player/settings.ts`).

`playerColors` also reaches an art adapter, as `color` and `ownerColor`.

## Publishing

See "The published replay packages" in the repo's `CONTRIBUTING.md`.
