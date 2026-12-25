# page

The match page with its replay first. It works but isn't finished, so its header carries the WIP badge. The page from
before it is still there at `/match/<id>?page=old`.

- Owns: the match read as openings and KOs in order (`match-story.ts`), the result line (`header/`), the list of
  openings and how the page plays them (`moments/`), the pictures of single moments and what is drawn over the match
  as it plays, with every attack pressed in it (`replay/`), the search over the openings (`search/`), what followed
  what in a player's strings (`strings/`), the KOs on the replay's seek line (`timeline/`), the small player that
  shows what a mark stands for (`clips/`), the sections about everybody (`stats/`), and the part about one player
  (`player/`).
- Exposes: `ReplayPage`.
- Depends on: `@brawltome/replay-viewer`, which plays the match and draws every picture, and the match folder's viewer
  wiring (`viewer/`), art (`stage/use-match-art.ts`), names, colours and move notation.

It is for matches with insights, so every stock or timed match with a timeline; any other keeps the plain page. Two
sides face each other over the stocks they took. With more than two, and in a timed match, they stand from the first
place down, in a row up to four and in two above that, each with its place (`header/`, `../places.ts`), and everything
below keeps that order. Behind the kind of match stands when it was played, as the match's row in a list says it. On a
narrow page only that and the map stand over the replay, and the result right under it. On a phone held sideways
(`sideways` in `styles.css`) the replay is as high as the screen lets it be with its controls, and the whole header
stands beside it. A timed match's points count up in the replay's corner, where the stocks stand in any other.

## Before the replay can play

A match opens with its art. Until then the viewer shows who plays on the map's picture, with the start button between
them: its rim fills while the art loads, and turns while the replay worker still draws it. Play can be pressed at once,
and the match starts when it can. A match that never gets art, such as an unranked one, plays with the players'
portraits, and so does one whose art fails or takes more than two minutes to be drawn. The page asks for art that is
being drawn every 4 seconds for two minutes, then every 24, and only while its tab is shown (`stage/use-match-art.ts`).

The page's head asks for the map's picture, the timeline and the art's manifest (`../replay-preloads.ts`), so they load
beside the scripts and not after them.

While the timeline downloads, and for a match that has none, nothing on the page plays: the marks are disabled and the
openings are plain rows (`isPlayable` in `viewer/viewer-answer.ts`). The line shows the KOs while it downloads, and is
gone with the rest of the control bar where there is nothing to play.

## Saving

The viewer's save menu has everything there is to save: an mp4 of the whole match or of a clip, and the replay file. A
match that can't play has no menu, so then the header links to the file. The menu also copies a link to the moment shown
(`../link/`). While a clip is picked the viewer
plays it over and over, and shows only the part of the timeline round it, with a frame to drag. Anything pressed
meanwhile, such as a KO, an opening or the timeline itself, moves the clip there (`clips/saved-clip.ts`) instead of the
replay.

## Marks and clips

A clip is the stretch of the match a figure stands for: from just before the first hit to the last one, or the KO. A
figure builds its clips with `clips/clip.ts` and hands them to `useClipMarks()`, whose props make any button

- open the one small player when it is pointed at or focused, and
- play the clip in the replay at the top of the page when it is pressed, with a button there that leads back and, for a
  figure with several clips, a step to the next one.

The replay stops when it is scrolled out of view or the small player opens, so only one of the two plays.

The timeline is the line in the viewer's control bar, or the replay's bottom edge on a phone, with the face of who took
each stock, or in grey who fell. `timeline/ko-places.ts` keeps the faces off each other, but gives them two thirds
of the line at most: with more KOs than that they overlap, so each stays near its moment. What everyone was at shows in the replay's corner, and over the line for the moment pointed at. A KO opens the
small player like any other mark, but on a phone, where they stand too close for a finger.

Moves are written as players write them, such as `dAir` and `nLight` (`replay/cast-code.ts`), and a gadget by what it
is. A greatsword string is written as the light attacks that were pressed for it.

Below the replay a colour is always the player who did it and grey is a miss (`stats/mark-look.ts`), so no section needs
a key.

The numbers under the replay give each player a bar made of their openings, the biggest first, and draw what they did
to a teammate as the same pieces in outline (`stats/NumbersSection.tsx`). The trees behind "Every follow-up" and the
dropped follow-ups come from the replay's presses; a match without its timeline leaves those out.

## Watching one hit

A press on anything that stands for a part of the match plays it and halts on its hit, slowed just before it: the first
hit of an opening, or the one that was searched for (`foundAtMs` in `search/search-option.ts`), and for a KO the one
that took the stock (`haltOf` in `clips/clip.ts`). A fall halts just before the KO, while the player is still drawn.
Play goes on from there. A mark that is one of a set (`ClipSet`) lets the replay step through the others.

A KO belongs to the opening whose last hit sent the player out, also when the insights credit none because the way to the
blast line took a while. So every hit is in the list once, and only falls and KOs by a teammate stand there without an
opening.

## Searching the openings

The field over the openings narrows the list by what landed, how it ended, what the enemy was caught in and, with more
than two players, who was hit (`search/`). Only what happened in the match is offered, each with how many openings it
leaves. A pick replaces the one of its own group, and picks of different groups narrow the list together
(`search/search-option.ts`). The faces and the KOs button under the field are such picks too.

What is found is marked on the timeline, which then shows only the KOs among it, and the replay's previous and next
buttons go through it, halting on the move that was searched for. Under a finger the menu is a sheet from the bottom, so
the keyboard only comes when its field is pressed. `/` opens the search, `N`, `P` and `R` step on, back and watch again.

## One player

Under the player switch every opening is read twice (`player/`), into findings: one thing about the player's match with
every time it happened (`player/finding.ts`). The openings the player lost are grouped by what they were doing when the
first hit came, which the insights record as its lead: attacking, in the air, on the ground, landing, dodging. With a
stock lost early and kill chances that took no stock they are "What to fix", ranked by the damage they cost
(`player/fixes.ts`). The openings the player won are grouped the same way by what the enemy was doing, each with the
moves that got in, and the stocks taken come last: "What worked" (`player/wins.ts`). Every opening is listed, also a
way that happened once, so the two add up to the player's neutral. Early stocks, missed kill chances and stocks taken
are openings of those same ways, so their lines have no damage of their own (`isCountedElsewhere`).

Every finding is one line in one list, what to fix over what worked, and the times of the picked one stand large beside
it, or under its line on a narrow page (`player/FindingBoard.tsx`). A picture plays its time in the replay as one of the
finding's times, so the replay steps on to the others, and "Watch all" plays them from the hardest. The line that is
pressed stays under the pointer, however tall its times are, and on a wide page the times show from their start
(`player/hold-place.ts`).

Under the findings is what the player's hands did (`player/MovesSection.tsx`): every move by its weapon as a chip
filled as far as it landed, with how often of how many tries and its damage, and the strings that did the most. These
come from the match summary and the openings, so a match without its timeline has them too.
