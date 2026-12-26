# page

The match page with its replay first. It works but isn't finished, so its header carries the WIP badge. The page from
before it is still there at `/match/<id>?page=old`.

- Owns: the match read as openings and KOs in order (`match-story.ts`), the result line (`header/`), the list of
  openings and how the page plays them (`moments/`), the pictures of single moments and what is drawn over the match
  as it plays, with every attack pressed in it (`replay/`), the search over the openings (`search/`), what followed
  what in a player's strings (`strings/`), the KOs on the replay's seek line (`timeline/`), the clip a mark
  stands for and what pointing at or pressing a mark does (`clips/`), the film that plays a clip on the page
  (`film/`), the scoreboard (`overview/`), what the sections share (`stats/`), and the part about one player (`player/`).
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

- play the clip on the screen beside it, when it is pointed at or focused, and
- play the clip in the replay at the top of the page when it is pressed, with a button there that leads back and, for a
  figure with several clips, a step to the next one.

A screen is one large picture with a place of its own next to its marks (`film/Screen.tsx`), so it covers nothing and
nothing moves: over the times of a finding, and beside the moves and strings. Under it a thin line is the whole match, with
a tick for every time (`film/MatchLine.tsx`). It rests on the first hit of what it played last. A mark without a screen
(`MarkPlace` in `clips/pointing.ts`) opens nothing when it is pointed at. On a phone nothing plays by itself: a tap on a
mark plays it on its screen, which stays under the bar of players, and a tap on the screen plays it in the replay.

`film/` is the one film for the screens and the scoreboard. Its rules are pure functions with tests: how much of a clip
plays (`pace.ts`), what the picture shows (`camera.ts`), the pieces of the line under it and whose turn it is
(`film-pieces.ts`), and who may play (`playing.ts`). `film-loop.ts` does the drawing. The rules that matter when changing it:

- The camera stands still: one picture holds the whole clip. Only where that would make the players small, as for a
  stock that is taken, does it move, in one slow glide.
- A film plays at the match's own speed to its end and cuts back to its start. It never fades, slows down or stands on a
  picture. When the pointer leaves, a screen plays its clip out first.
- It draws over the match what is switched on in the replay's View menu, nothing of its own, and the stills follow the
  menu too.
- One picture moves at a time on the whole page. The film that started last plays and the one before waits, and the
  replay stops when a film is on or when it is scrolled out of view.
- A film shows nothing until its first picture is drawn whole, and keeps its last whole picture while art is on its
  way, so no face tile ever stands in for a fighter.
- Pointing sends no request and moves nothing on the page. With reduced motion a film is its still at the first hit.
  A match without a replay has no screens, and its marks can't be pressed. Its scoreboard shows the facts alone.

## The scoreboard

Right under the replay every player has a panel, the winners first (`overview/PlayerPanel.tsx`): the stocks they took,
their damage by weapon and a row of stats, all read once in `overview/board.ts`. Each part of a panel opens a film with the
facts behind it under it, such as which weapon hit how often. The facts are cells (`overview/film-cell.ts`), each with the
clip that shows it, built per part in `stock-cells.ts`, `damage-cells.ts` and `stat-cells.ts`. A move
is best shown by a stock it took, then by a string it started, and no two moves of a weapon show the same moment while
there is another (`clips-of-each.ts`). Moves that only landed together share one, which plays once with all of them lit.

The film floats under the board, as wide as the player's side, so it never covers a panel; in a low window it takes the
best room there is (`overview/film-place.ts`). When it opens, moves on and closes is in `overview/film-control.ts`: a pointer
on its way into the film crosses other parts without changing it. Where the sides stand under each other, as on a phone,
a tap opens it under the player's own panel.

The timeline is the line in the viewer's control bar, or the replay's bottom edge on a phone, with the face of who took
each stock, or in grey who fell. `timeline/ko-places.ts` keeps the faces off each other, but gives them two thirds
of the line at most: with more KOs than that they overlap, so each stays near its moment. What everyone was at shows
in the replay's corner, and over the line for the moment pointed at. Pointing at a KO says who went out, to what and
at how much damage in a line of words over it, with no picture: the replay is right above, and a press plays it there.
On a phone the faces stand too close for a finger, so a press there only seeks.

Moves are written as players write them, such as `dAir` and `nLight` (`replay/cast-code.ts`), and a gadget by what it
is. A greatsword string is written as the light attacks that were pressed for it.

Below the replay a colour is always the player who did it and grey is a miss (`stats/mark-look.ts`), so no section needs
a key.

The trees behind "Every follow-up" and the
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

Every finding is one line in one list, what to fix over what worked, and the times of the picked one stand beside it
under their screen, or under its line on a narrow page (`player/FindingBoard.tsx`). A press on a time plays it in the replay
as one of the finding's times, so the replay steps on to the others, and "Watch all" plays them from the hardest. The line that is
pressed stays under the pointer, however tall its times are, and on a wide page the times show from their start
(`player/hold-place.ts`).

Under the findings is what the player's hands did (`player/MovesSection.tsx`): every move by its weapon as a chip
filled as far as it landed, with how often of how many tries and its damage, and the strings that did the most. These
come from the match summary and the openings, so a match without its timeline has them too.
