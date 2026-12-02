# Adding a new legend

What to change in this repo when Brawlhalla releases a legend. Until these steps are done, the legend's career rows
are left out of player profiles and its avatar shows as the random legend.

## 1. Regenerate the game data

`packages/game-data/src/generated/*` is written by `packages/game-data/scripts/ingest.ts` from an extract of the
game's `Game.swz` and `Init.swz`. The archives have to be extracted with the key of the current patch; the key
changes with patches, so an extract tool that still has the old one fails on the archive header.

The script reads its own layout, so convert the extract to it first:

```
<extract root>/
  Game/_manifest.json     [{ "i": 0, "sniff": "HeroTypes" }, { "i": 1, "sniff": "binary" }, ...]
  Game/entry-000.xml
  Game/entry-001.bin
  Init/_manifest.json
  Init/entry-000.xml
```

- `i` is the entry's number, written with three digits in the file name.
- `sniff` is the root tag of an XML entry, or `binary` for anything else. XML entries end in `.xml`, the rest in
  `.bin`.
- The script takes `HeroTypes` from `Game` and `LevelTypes` from `Init`, and finds the `powerTypes`, `hurtboxTypes`
  and `costumeTypes` tables among the `binary` entries of `Game` by their first line.

Then run it with the absolute path of the extract root. It also asks Brawlhalla's site for the crossover list, so it
needs a network connection:

```bash
BRAWLTOME_SWZ_EXTRACT_ROOT=/absolute/path/to/extract bun run --filter @brawltome/game-data generate
```

Commit the regenerated files and add the legend to the lookup test in `packages/game-data/tests/game-data.test.ts`.

## 2. Check the legend's key

The worker matches a legend in a V0 answer by id and by `legend_name_key`. Our side of the key comes from
`legendSlug` in `packages/game-data/src/reference-data.ts`: the display name in lower case without diacritics.

Compare that with the `legend_name_key` the V0 player stats return for the new legend. When they differ, add the
legend's id to `LEGEND_SLUG_OVERRIDES` in the same file. A key that doesn't match raises no error: the legend's rows
are dropped while the rest of the profile refreshes as usual. How to make a keyed V0 request on the server is under
[BrawlhallaSourceUnavailable](alerts.md#brawlhallasourceunavailable).

## 3. Add the avatar

- Put the image at `apps/site/public/images/legends/avatars/<key>.png`. A name with `&` breaks once it is encoded, so
  such a key gets another file name through `avatarFileOverrides`.
- Add the key to `knownLegendKeys` in `apps/site/src/components/guild/legend-avatar-url.ts`.
  `apps/site/tests/legend-avatar-url.test.ts` fails when a key has no file or a file has no key.

The portraits are in the game's `UI_Icons.swf`, in two sprites: `a_PortraitIconAnimations` has square tiles and
`a_PortraitIconAnimationsMTL` has the art cut at an angle. Each frame has a label with the legend's `HeroName` (the
internal name in `HeroTypes`, not the display name), so find the frame by its label. Frame numbers start at 0 in
brawlhalla-anims and at 1 in JPEXS. The newest avatar is the square tile rendered at 964 px; the older ones are
smaller and match neither sprite exactly.

## 4. Route the avatar to the site

`web` still answers `/images/legends/avatars/` and only has the avatars it was built with. A new avatar needs its own
`Path(...)` in the site's Traefik rule, in three places that have to match: `infra/app/compose.yml`,
`infra/app/verify-rendered-topology.ts` and `infra/app/tests/rendered-topology.test.ts`. See "Adding a route to the
site" in [deploys.md](deploys.md#changes-that-need-care) for what that deploy does.

## 5. Check it

```bash
bun run lint && bun run typecheck && bun test packages/game-data apps/site/tests/legend-avatar-url.test.ts
bun run infra:app:check
```

After the deploy, open a profile of someone who plays the legend and confirm the row and the avatar are there.
