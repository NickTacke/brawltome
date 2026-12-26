# Adding a new legend

What to change in this repo when Brawlhalla releases a legend. Until these steps are done, the legend's career rows
are left out of player profiles and its avatar shows as the random legend.

## 1. Regenerate the game data

`packages/game-data/src/generated/legends.ts` is written by `packages/game-data/scripts/ingest.ts` from an extract of
the game's `Game.swz`. The archive has to be extracted with the key of the current patch; the key changes with patches,
so an extract tool that still has the old one fails on the archive header.

The script reads its own layout, so convert the extract to it first:

```
<extract root>/
  Game/_manifest.json     [{ "i": 0, "sniff": "HeroTypes" }, { "i": 1, "sniff": "binary" }, ...]
  Game/entry-000.xml
  Game/entry-001.bin
```

- `i` is the entry's number, written with three digits in the file name.
- `sniff` is the root tag of an XML entry, or `binary` for anything else. XML entries end in `.xml`, the rest in
  `.bin`.
- The script reads only the `HeroTypes` entry.

Then run it with the absolute path of the extract root:

```bash
BRAWLTOME_SWZ_EXTRACT_ROOT=/absolute/path/to/extract bun run --filter @brawltome/game-data generate
```

Commit the regenerated file and add the legend to the lookup test in `packages/game-data/tests/game-data.test.ts`.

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

The portraits are in the game's `UI_Icons.swf`: `a_Roster_Pose_<name>M`, with the legend's `HeroName` (the internal
name in `HeroTypes`, not the display name). `scripts/crossover-portraits.ts` in brawlhalla-anims draws those of the
crossovers in the frame our avatars have, see below.

## 4. Add new crossovers

A player who wears a crossover shows its portrait in place of their legend's: in a match the one they played, anywhere
else the one they wore last on that legend. Until these steps are done, a new crossover shows its legend. Other skins
have no portrait here, epic ones included, because few of those still show who the legend is.

A patch can bring crossovers without a new legend. In brawlhalla-anims, on the machine with the game files:

```bash
node scripts/crossover-portraits.ts <game folder> out/portraits
```

- Upload the pictures in `out/portraits/crossovers` to `site/crossovers/` in the art bucket, as `image/webp` with
  `cache-control: public, max-age=31536000, immutable`. A name has a hash of its picture, so a file that is there
  already is the same one: never overwrite or delete any.
- Then put `out/portraits/crossover-portraits.ts` over
  `apps/site/src/components/guild/crossover-portraits.ts`. The site only shows what that table names, so upload first.

## 5. Check it

```bash
bun run lint && bun run typecheck && bun test packages/game-data apps/site/tests/legend-avatar-url.test.ts
```

After the deploy, open a profile of someone who plays the legend and confirm the row and the avatar are there.
