# page

The match page with its replay first. It works but isn't finished, so its header carries the WIP badge. The page from
before it is still there at `/match/<id>?page=old`.

- Owns: the match read as openings and KOs in order (`match-story.ts`), the result line (`header/`), the list of
  openings and how the page plays them (`moments/`), the pictures of single moments and what is drawn over the match
  as it plays, with every attack pressed in it (`replay/`), what followed what in a player's strings (`strings/`), the
  damage everyone carried and the KOs as the replay's seek line (`timeline/`), the small player that shows what a mark
  stands for (`clips/`), and the sections below (`stats/`).
- Exposes: `ReplayPage`.
- Depends on: `@brawltome/replay-viewer`, which plays the match and draws every picture, and the match folder's viewer
  wiring (`viewer/`), art (`stage/use-match-art.ts`), names, colours and move notation.

It is for matches with insights, so stock 1v1s and 2v2s; every other match keeps the plain page.

## Marks and clips

A clip is the stretch of the match a figure stands for: from just before the first hit to the last one, or the KO. A
figure builds its clips with `clips/clip.ts` and hands them to `useClipMarks()`, whose props make any button

- open the one small player when it is pointed at or focused, and
- play the clip in the replay at the top of the page when it is pressed, with a button there that leads back and, for a
  figure with several clips, a step to the next one.

The replay stops when it is scrolled out of view or the small player opens, so only one of the two plays.

The timeline is a lane for each player: their lives, each climbing in the game's own damage colours up to the KO that
ended it, with who took it. A KO there opens the small player like any other mark.

Below the replay a colour is always the player who did it and grey is a miss (`stats/mark-look.ts`), so no section needs
a key. A section shows the few rows that matter most and keeps the rest behind "N more".

The numbers under the replay give each player a bar made of their openings, the biggest first, and draw what they did
to a teammate as the same pieces in outline (`stats/NumbersSection.tsx`). The strings are read from the openings too
(`strings/landed-strings.ts`), so the two agree. The trees behind "All strings" and the dropped follow-ups come from the
replay's presses, and so do the moves; a match without its timeline leaves those out.
