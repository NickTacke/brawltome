# page

The match page with its replay first, shown for `/match/<id>?page=new` while it is being built. Without the parameter
the route shows the page it always has.

- Owns: the match read as openings and KOs in order (`match-story.ts`), the result line (`header/`), the list of
  openings and how the page plays them (`moments/`), the pictures of single moments and what is drawn over the match
  as it plays (`replay/`), the stocks as the replay's seek line (`timeline/`), the small player that shows what a mark
  stands for (`clips/`), and the sections below (`stats/`).
- Exposes: `LazyReplayPage`, which downloads the page only where it is shown.
- Depends on: `@brawltome/replay-viewer`, which plays the match and draws every picture, and the match folder's viewer
  wiring (`viewer/`), art (`stage/use-match-art.ts`), names, colours and move notation.

It is for matches with insights, so stock 1v1s and 2v2s; every other match keeps the plain page.
