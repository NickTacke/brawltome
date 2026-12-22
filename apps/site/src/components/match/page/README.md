# page

The match page with its replay first. It works but isn't finished, so its header carries the WIP badge. The page from
before it is still there at `/match/<id>?page=old`.

- Owns: the match read as openings and KOs in order (`match-story.ts`), the result line (`header/`), the list of
  openings and how the page plays them (`moments/`), the pictures of single moments and what is drawn over the match
  as it plays, with every attack pressed in it (`replay/`), what followed what in a player's strings (`strings/`), the
  damage everyone carried and the KOs as the replay's seek line (`timeline/`), the small player that shows what a mark
  stands for (`clips/`), the sections about everybody (`stats/`), and the part about one player (`player/`).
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
a key.

The numbers under the replay give each player a bar made of their openings, the biggest first, and draw what they did
to a teammate as the same pieces in outline (`stats/NumbersSection.tsx`). The trees behind "Every follow-up" and the dropped follow-ups come from the
replay's presses; a match without its timeline leaves those out.

## Watching one hit

A press on anything that stands for a part of the match plays it and halts on its hit, slowed just before it: the first
hit of an opening, and for a KO the one that took the stock (`haltOf` in `clips/clip.ts`, `haltOfMoment` in `match-story.ts`). Play goes on from there. A
mark that is one of a set (`ClipSet`) lets the replay step through the others.

## One player

Under the player switch every opening is read twice (`player/`), into findings: one thing about the player's match with
every time it happened (`player/finding.ts`). The openings the player lost are grouped by what they were doing when the
first hit came, which the insights record as its lead: attacking, in the air, on the ground, landing, dodging. With a
stock lost early and kill chances that took no stock they are "What to fix", ranked by the damage they cost
(`player/fixes.ts`). The openings the player won are grouped the same way by what the enemy was doing, each with the
moves that got in, and the stocks taken come last: "What worked" (`player/wins.ts`). Every opening is listed, so the
two add up to the player's neutral; a way that happened once ranks last by itself.

The findings can be gone through in two ways, to be chosen between on the live page. `?player=a`, which is also what
no choice gives, lays every finding open with all its times as small pictures, what to fix beside what worked
(`player/FindingStrips.tsx`). `?player=b` puts every finding on one line and shows the times of the picked one large
beside the list (`player/FindingBoard.tsx`). In both a picture plays its time in the replay as one of the finding's
times, so the replay steps on to the others, and "Watch all" plays them from the hardest.

Under the findings is what the player's hands did (`player/MovesSection.tsx`): every move by its weapon as a chip
filled as far as it landed, with how often of how many tries and its damage, and the strings that did the most. These
come from the match summary and the openings, so a match without its timeline has them too.

## Watching one hit

A press on anything that stands for a part of the match plays it and halts on its hit, slowed just before it: the first
hit of an opening, and for a KO the one that took the stock (`haltOf` in `clips/clip.ts`, `haltOfMoment` in `match-story.ts`). Play goes on from there. A
mark that is one of a set (`ClipSet`) lets the replay step through the others.

## One player

Under the player switch every opening is read twice (`player/`). The ones the player lost are grouped by what they were
doing when the first hit came, which the insights record as its lead: attacking, in the air, on the ground, landing,
dodging. With a stock lost early and kill chances that took no stock they are "What to fix", ranked by the damage they
cost. The ones the player won are grouped by the move that got in: "What worked".

Both are a list with one row open and every time it happened beside it as pictures. A row needs to have happened twice,
as once says nothing; only a stock lost early stands alone.
